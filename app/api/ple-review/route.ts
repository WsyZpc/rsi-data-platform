import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { pleReviewTasks } from '@/src/flows/ple-review';
import type { PleGradingResult, PlePhysicalCheck, PleReviewResult, PleReviewRun, PleReviewTaskId } from '@/src/flows/ple-review';

export const runtime = 'nodejs';

const flowPrefix = '@com.horsecoder.common.whuTalent.flowTesting.core/FLOW_PLE_';
const runTimeoutMs = 60 * 60 * 1000;
const executeFile = promisify(execFile);

// Preserve the latest run per task between requests and local development reloads.
const reviewServer = globalThis as typeof globalThis & {
  pleReviewRuns?: Map<PleReviewTaskId, PleReviewRun>;
};
const runs = reviewServer.pleReviewRuns ??= new Map();
const responseHeaders = { 'Cache-Control': 'no-store' };

function failure(status: number, message: string) {
  return Response.json({ message }, { status, headers: responseHeaders });
}

function runResponse(run: PleReviewRun, status = 200) {
  return Response.json(run, { status, headers: responseHeaders });
}

function isTaskId(value: unknown): value is PleReviewTaskId {
  return typeof value === 'string' && Object.hasOwn(pleReviewTasks, value);
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
}

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value : null;
}

function count(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function finite(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseRecord(value: unknown) {
  if (typeof value !== 'string') return asRecord(value);
  try {
    return asRecord(JSON.parse(value));
  } catch {
    return undefined;
  }
}

function physicalChecks(value: unknown): PlePhysicalCheck[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown) => {
    const row = asRecord(entry);
    const claimId = text(row?.claim_id);
    const status = text(row?.status);
    if (!row || !claimId || !status) return [];
    const residuals = Array.isArray(row.residuals) ? row.residuals.flatMap((entry: unknown) => {
      const finding = asRecord(entry);
      const role = text(finding?.role);
      const code = text(finding?.code);
      return role && code ? [{ role, code }] : [];
    }) : [];
    const expectedValue = typeof row.expected_value === 'number' && Number.isFinite(row.expected_value)
      ? row.expected_value
      : null;
    return [{ claimId, status, expectedValue, unit: text(row.unit), residuals }];
  });
}

function postToRsi(endpoint: URL, payload: string, signal: AbortSignal) {
  const request = endpoint.protocol === 'https:' ? httpsRequest : httpRequest;
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const connection = request(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(payload),
      },
      signal,
    }, (response) => {
      response.setEncoding('utf8');
      let body = '';
      response.on('data', (chunk: string) => { body += chunk; });
      response.on('error', reject);
      response.on('end', () => resolve({ status: response.statusCode ?? 0, body }));
    });
    connection.on('error', reject);
    connection.end(payload);
  });
}

async function gradeArtifact(task: string, artifact: string | null, status: string, taskRoot: string): Promise<PleGradingResult> {
  if (!artifact || status === 'TRANSPORT_PAUSED') return { state: 'skipped', message: '本次没有完成可提交评分的交付物。' };
  const script = process.env.PLE_SCORER_SCRIPT;
  const kit = process.env.PLE_EVAL_KIT;
  const artifactRoot = process.env.PLE_SCORE_ARTIFACT_ROOT;
  if (!script || !kit || !artifactRoot) return { state: 'skipped', message: '本次评分未配置，详见前端 README。' };
  const python = process.env.PLE_SCORER_PYTHON || join(kit, '.venv', 'bin', 'python');
  const runsDir = process.env.PLE_SCORE_RUNS_DIR || join(homedir(), 'ple-score-runs');
  try {
    const { stdout } = await executeFile(python, [
      script, '--task', task, '--artifact', artifact, '--artifact-root', artifactRoot,
      '--kit', kit, '--tasks-dir', taskRoot, '--runs-dir', runsDir,
    ], { encoding: 'utf8', maxBuffer: 64 * 1024, timeout: 21 * 60 * 1000 });
    const payload = parseRecord(stdout);
    const score = finite(payload?.score);
    if (payload?.state === 'measured' && score !== null) {
      const result: PleGradingResult = { state: 'measured', score, points: finite(payload.weighted_points),
        maximum: finite(payload.possible_weighted_points) };
      if (task === pleReviewTasks.site.taskId) {
        const constraints = asRecord(payload.constraints);
        const satisfied = count(constraints?.satisfied);
        const total = count(constraints?.total);
        result.engineering = {
          feasible: payload.verdict === 'FEASIBLE' ? true : payload.verdict === 'INFEASIBLE' ? false : null,
          constraints: satisfied !== null && total !== null && total > 0 && satisfied <= total ? { satisfied, total } : null,
        };
      }
      return result;
    }
    if (payload?.state === 'unmeasured' || payload?.state === 'error') {
      return { state: payload.state, message: text(payload.message) ?? '本次评分未得到有效结果。' };
    }
  } catch {
    return { state: 'error', message: '评分进程无法启动或超时，请检查评分环境。' };
  }
  return { state: 'error', message: '评分入口没有返回可读的结果。' };
}

async function runReview(task: (typeof pleReviewTasks)[PleReviewTaskId], instruction: string, taskRoot: string): Promise<PleReviewResult> {
  const backend = process.env.RSI_BACKEND_ORIGIN || 'http://127.0.0.1:18080';
  const timeout = AbortSignal.timeout(runTimeoutMs);
  let response: Awaited<ReturnType<typeof postToRsi>>;
  try {
    response = await postToRsi(new URL('/api/engine/flow', backend), JSON.stringify({
      flowId: flowPrefix + task.flow,
      params: {
        task_dir: task.taskDir,
        instruction,
        expected_schema: task.schema,
      },
    }), timeout);
  } catch {
    throw new Error(timeout.aborted
      ? '等待 RSI 返回已超时，请先查看 Java 后端日志确认本次运行状态。'
      : '连接 RSI 后端失败，请确认 Java 服务已启动并检查前端代理地址。');
  }
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`RSI 返回 HTTP ${response.status}，请查看 Java 后端的本次运行日志。`);
  }

  let board: Record<string, unknown> | undefined;
  try {
    const envelope = JSON.parse(response.body);
    const serialized: unknown = envelope?.data?.value?.result;
    if (typeof serialized === 'string') board = asRecord(JSON.parse(serialized));
  } catch {
    throw new Error('RSI 返回的任务结果无法解析。');
  }

  const status = text(board?.route_status);
  const returnedDirectory = text(board?.task_dir)?.replaceAll('\\', '/');
  const returnedTaskId = text(board?.task_id) ?? returnedDirectory?.split('/')[0];
  if (!board || !status || returnedTaskId !== task.taskId) {
    throw new Error('未收到所选题目的审查结果，请检查 Java 后端版本和日志。');
  }

  const skills = asRecord(board.trace_metrics);
  const metrics = asRecord(skills?.coverage_attribution_audit);
  const solver = asRecord(skills?.engineering_solver);
  const patchStatus = text(solver?.patch_status);
  const fill = asRecord(board.fill_coverage);
  const covered = count(fill?.covered) ?? count(metrics?.covered_count);
  const required = count(fill?.required) ?? count(metrics?.required_count);
  const artifactPath = text(board.artifact_path);
  const ifc = asRecord(skills?.build_site_ifc);
  const buildings = count(ifc?.buildings);
  const networks = count(ifc?.networks);
  return {
    status,
    retries: count(board.retry_count),
    coverage: covered !== null && required !== null && required > 0 ? { covered, required } : null,
    schemaOk: artifactPath && typeof board.schema_ok === 'boolean' ? board.schema_ok : null,
    artifactError: text(board.generation_error) ?? (board.schema_ok === false ? text(board.schema_error) : null),
    ifcCounts: buildings !== null && networks !== null ? { buildings, networks } : null,
    artifactPath,
    traceId: text(board.trace_id),
    decisionReason: text(parseRecord(board.retry_feedback)?.reason),
    physicalChecks: physicalChecks(board.physical_check_results),
    physicalPatch: patchStatus ? { status: patchStatus, calls: count(solver?.patch_calls) } : null,
    grading: await gradeArtifact(task.taskId, artifactPath, status, taskRoot),
  };
}

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const taskId = searchParams.get('task');
  if (!isTaskId(taskId)) return failure(400, '请选择一个已配置的 PLE 题目。');
  const run = runs.get(taskId);
  if (!run || run.id !== searchParams.get('run')) {
    return failure(404, '找不到这次运行，请先检查后端日志。');
  }
  return runResponse(run);
}

export async function POST(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return failure(415, '请以 JSON 提交题目。');
  }

  const input = asRecord(await request.json().catch(() => null));
  const taskId = input?.task;
  if (!isTaskId(taskId)) return failure(400, '请选择一个已配置的 PLE 题目。');

  const task = pleReviewTasks[taskId];
  const taskRoot = process.env.PLE_TASKS_ROOT || join(homedir(), 'ple_harness', 'data', 'tasks');
  const taskPath = join(taskRoot, task.taskId);
  let instruction: string;
  try {
    const [taskText, materials] = await Promise.all([
      readFile(join(taskPath, 'instruction.md'), 'utf8'),
      stat(join(taskPath, task.materials)),
    ]);
    if (!taskText.trim() || !materials.isDirectory()) {
      return failure(422, '本地题面或材料目录不完整。');
    }
    instruction = taskText;
  } catch {
    return failure(422, '无法读取本地题面或材料，请检查 PLE 开发集目录。');
  }

  const existing = runs.get(taskId);
  if (existing?.state === 'running') return runResponse(existing, 202);

  const id = randomUUID();
  const run: PleReviewRun = { id, state: 'running' };
  runs.set(taskId, run);
  void runReview(task, instruction, taskRoot).then((result) => {
    runs.set(taskId, { id, state: 'finished', result });
  }, (error: unknown) => {
    const message = error instanceof Error ? error.message : '运行失败，请检查 RSI 后端日志。';
    runs.set(taskId, { id, state: 'failed', message });
  });
  return runResponse(run, 202);
}
