import React, { useEffect, useMemo, useRef, useState } from 'react';
import styles from './index.module.css';
import type { LoginProps } from './types';

import VisualDiagram from '@horsecoder/visual-core';
import { Button, Modal } from 'antd';
import { pleReviewTasks } from '@/src/flows/ple-review';
import type { PleCaseFeedback, PleReviewResult, PleReviewRun, PleReviewTaskId } from '@/src/flows/ple-review';

import type {
  ElementState,
  ViewState,
  LinkState,
  VisualCanvasConfig,
  VisualElementConfig,
  VisualLinkConfig,
  VisualToolbarConfig,
} from '@horsecoder/visual-core';
import StandardModelEntityWrapper from '@/components/StandardModelEntity/wrapper';
import StandardModelLinkWrapper from '@/components/StandardModelLink/wrapper';
import type { Point } from '@/utils/design/Point';
import { refreshCanvasLocked, setView } from './handler/handler/diagramHandler';

import lesView from '@/public/weekly-flow-assets/les.json';
import fillView from '@/public/weekly-flow-assets/fill.json';
import landscapeView from '@/public/weekly-flow-assets/landscape.json';
import estimateView from '@/public/weekly-flow-assets/estimate.json';
import fireView from '@/public/weekly-flow-assets/fire.json';
import siteView from '@/public/weekly-flow-assets/site.json';

const reviewNodeSize = { width: 166, height: 55 };

function toReviewView(view: typeof lesView): ViewState {
  const sourceSize = view.elements[0].pendant.data.detail.size;
  const position = ({ x, y }: Point): Point => ({
    x: 35 + x * reviewNodeSize.width / sourceSize.width,
    y: y * reviewNodeSize.height / sourceSize.height,
  });

  return {
    ...view,
    elements: view.elements.map((element) => {
      const { detail } = element.pendant.data;
      const coordinates = position(element);
      return {
        ...element,
        ...coordinates,
        type: 'fill-node',
        pendant: { data: { ...element.pendant.data, detail: {
          ...detail, size: reviewNodeSize, component: { ...detail.component, ...coordinates },
        } } },
      };
    }),
    links: view.links.map((link) => {
      const { detail } = link.pendant.data;
      const points = link.points.map(position);
      return {
        ...link,
        type: 'fill-relation',
        points,
        pendant: { data: { ...link.pendant.data, detail: {
          ...detail, link: { ...detail.link, points },
        } } },
      };
    }),
  };
}

const workflows = [
  { id: 'les', label: 'LES 网格分辨率', view: toReviewView(lesView) },
  { id: 'fill', label: '填土压实验收', view: toReviewView(fillView) },
  { id: 'landscape', label: '景观 L4', view: toReviewView(landscapeView) },
  { id: 'estimate', label: '工程估算', view: toReviewView(estimateView) },
  { id: 'fire', label: 'E119 火灾验证', view: toReviewView(fireView) },
  { id: 'site', label: '数据中心 IFC', view: toReviewView(siteView) },
] as const;

const reviewStatusLabels: Record<string, string> = {
  PASS: '通过',
  EVIDENCE_HOLD: '证据待核',
  TRANSPORT_PAUSED: '通信暂停',
  RETRY_CONFLICT: '待重查冲突',
  MAX_RETRY_REACHED: '校验未通过／已达到返修上限',
};

function reviewStatus(status: string) {
  return reviewStatusLabels[status] ?? status;
}

async function readReviewRun(response: Response): Promise<PleReviewRun> {
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.message || '无法取得运行状态，请检查 RSI 后端日志。');
  }
  return body;
}

function FillReviewNode({ element }: { element: { state: ElementState } }) {
  return (
    <div className={styles.fillNode} style={{ backgroundColor: element.state.color }}>
      {element.state.name}
    </div>
  );
}

function FillReviewLink({ link }: { link: { state: LinkState; slotFrom?: Point } }) {
  const { color = '#547181', name, pendant } = link.state;
  const route = pendant?.data.detail.link.points as Point[] | undefined;
  const first = link.state.points[0];
  // The canvas projects its generated slot into the visible SVG using the current view offset.
  const offsetX = first && link.slotFrom ? first.x - link.slotFrom.x : 0;
  const offsetY = first && link.slotFrom ? first.y - link.slotFrom.y : 0;
  const points: Point[] = route?.map(({ x, y }) => ({ x: x + offsetX, y: y + offsetY })) ?? link.state.points;
  if (points.length < 2) return null;

  const end = points[points.length - 1];
  const previous = points[points.length - 2];
  const dx = end.x - previous.x;
  const dy = end.y - previous.y;
  const length = Math.hypot(dx, dy);
  if (!length) return null;
  const baseX = end.x - 9 * dx / length;
  const baseY = end.y - 9 * dy / length;
  const sideX = 4 * dy / length;
  const sideY = 4 * dx / length;
  const line = points.map(({ x, y }) => x + ',' + y).join(' ');
  const arrow = [end, { x: baseX + sideX, y: baseY - sideY }, { x: baseX - sideX, y: baseY + sideY }]
    .map(({ x, y }) => x + ',' + y).join(' ');

  let labelSegment = 1;
  for (let i = 2; i < points.length; i++) {
    const distance = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    const best = Math.hypot(
      points[labelSegment].x - points[labelSegment - 1].x,
      points[labelSegment].y - points[labelSegment - 1].y,
    );
    if (distance > best) labelSegment = i;
  }
  const [from, to] = [points[labelSegment - 1], points[labelSegment]];
  const vertical = from.x === to.x;

  return (
    <g>
      <polyline points={line} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
      <polygon points={arrow} fill={color} />
      {name && (
        <text
          x={(from.x + to.x) / 2 + (vertical ? 12 : 0)}
          y={(from.y + to.y) / 2 - (vertical ? 4 : 9)}
          textAnchor={vertical ? 'start' : 'middle'}
          className={styles.fillLinkLabel}
          fill={color}
        >
          {name}
        </text>
      )}
    </g>
  );
}

/**
 * 组件布局: 登录
 */
const patchStatusLabels: Record<string, string> = {
  applied: '已应用', rejected: '校验未通过', evidence_missing: '待补证',
};
const physicalStatusLabels: Record<string, string> = {
  consistent: '复算一致', mismatch: '数值不一致', unverified: '待核',
};
const physicalRoleLabels: Record<string, string> = {
  result: '结果', numerator: '分子', denominator: '分母', base: '基准量', level: '层级',
};

const LoginPage: React.FC<LoginProps> = () => {
  const [runError, setRunError] = useState('');
  const [running, setRunning] = useState(false);
  const [workflow, setWorkflow] = useState<(typeof workflows)[number]>(workflows[0]);
  const [results, setResults] = useState<Partial<Record<PleReviewTaskId, PleReviewResult>>>({});
  const [resultOpen, setResultOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ task: string; cases?: PleCaseFeedback[]; error?: string }>();
  const taskId = workflow.id;
  const score = pleReviewTasks[taskId];
  const result = results[taskId];
  const engineering = result?.grading?.state === 'measured' ? result.grading.engineering : null;
  const physicalChecks = result?.physicalChecks ?? [];
  const caseFeedback = feedback?.task === workflow.id ? feedback : null;

  function openResult() {
    if (!resultOpen) setFeedback(undefined);
    setResultOpen(true);
  }

  useEffect(() => {
    if (!resultOpen) return;
    const controller = new AbortController();
    const task = workflow.id;
    async function loadFeedback() {
      try {
        const query = new URLSearchParams({ task });
        const response = await fetch('/api/ple-case-feedback?' + query, { signal: controller.signal });
        const data = await response.json() as { cases?: PleCaseFeedback[]; message?: string };
        if (!response.ok || !Array.isArray(data.cases)) throw new Error(data.message ?? '案例记录暂不可用。');
        if (!controller.signal.aborted) setFeedback({ task, cases: data.cases });
      } catch (error) {
        if (!controller.signal.aborted) {
          setFeedback({ task, error: error instanceof Error ? error.message : '案例记录暂不可用。' });
        }
      }
    }
    void loadFeedback();
    return () => controller.abort();
  }, [resultOpen, workflow.id]);

  // 内部数据: diagramRefInner(diagramRef)
  const diagramRef = useRef<React.ComponentRef<typeof VisualDiagram>>(null);
  // 内部数据: 工具栏配置(toolbarConfig)
  const toolbarConfig: VisualToolbarConfig = useMemo(() => [], []);

  useEffect(() => {
    if (diagramRef.current) {
      refreshCanvasLocked(diagramRef, true);
      setView(diagramRef, workflow.view);
    }
  }, [workflow]);

  const elementConfig: VisualElementConfig = useMemo(
    () => ({
      components: {
        'fill-node': { component: FillReviewNode, minSize: reviewNodeSize },
        model: {
          component: StandardModelEntityWrapper,
          minSize: {
            width: 100,
            height: 55,
          },
        },
      },
    }),
    [],
  );

  const linkConfig: VisualLinkConfig = useMemo(
    () => ({
      components: {
        'fill-relation': { component: FillReviewLink, hasArrow: true, showName: true },
        relation: {
          component: StandardModelLinkWrapper,
          hasArrow: true,
          showName: true,
        },
      },
    }),
    [],
  );

  const canvasConfig: VisualCanvasConfig = useMemo(
    () => ({
      toolbarConfig,
      elementConfig,
      linkConfig,
      globalConfig: {
        gridSize: 25,
      },
    }),
    [toolbarConfig, elementConfig, linkConfig],
  );


  return (
    <>
      <div
        className={styles.div}
      >
        <div className={styles.workflowSelector} role="group" aria-label="选择编排">
          {workflows.map((option) => (
            <Button
              key={option.id}
              type={workflow.id === option.id ? 'primary' : 'default'}
              aria-pressed={workflow.id === option.id}
              disabled={running}
              onClick={() => { setWorkflow(option); setRunError(''); }}
            >
              {option.label}
            </Button>
          ))}
        </div>
        <span className={styles.workflowSummary} aria-live="polite">
          {score.baseline !== null ? (
            <>
              基线 {score.baseline}/{score.possible}
              {score.recorded !== null && ' · 历史本地评分 ' + score.recorded + '/' + score.possible}
              {'（' + score.scoreMethod + '）'}
            </>
          ) : score.scoreMethod}
          {running && ' · 正在运行并等待评分'}
          {result && !running && (
            <>
              {' · 本次：' + reviewStatus(result.status)}
              {result.retries !== null && ' · 局部修订 ' + result.retries + ' 次'}
              {result.coverage && ' · 覆盖 ' + result.coverage.covered + '/' + result.coverage.required}
              {result.grading?.state === 'measured'
                ? ' · 本次实测 ' + result.grading.score.toFixed(3)
                : ' · 本次未测得分数'}
            </>
          )}
        </span>
        {runError && <span role="alert">{runError}</span>}
        {taskId === 'site' && <Button type="link" href="/weekly-flows?task=site">查看 P10 全图</Button>}
        <Button type="link" onClick={openResult}>{result && !running ? '查看本次结果' : '查看案例记录'}</Button>
        <Button
          className={styles.divButton0}
          type="primary"
          loading={running}
          onClick={async () => {
            setRunError('');
            setRunning(true);
            setResults((previous) => ({ ...previous, [taskId]: undefined }));
            try {
              const response = await fetch('/api/ple-review', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ task: taskId }),
              });
              let run = await readReviewRun(response);
              const query = new URLSearchParams({ task: taskId, run: run.id });
              while (run.state === 'running') {
                await new Promise((resolve) => setTimeout(resolve, 2500));
                run = await readReviewRun(await fetch('/api/ple-review?' + query, { cache: 'no-store' }));
              }
              if (run.state === 'failed') throw new Error(run.message);
              const review = run.result;
              setResults((previous) => ({ ...previous, [taskId]: review }));
              openResult();
            } catch (error) {
              setRunError(error instanceof Error ? error.message : '运行失败。');
            } finally {
              setRunning(false);
            }
          }}
        >
          运行
        </Button>
      </div>
      <VisualDiagram
        // className={styles.divDiv0}
        ref={diagramRef}
        // {...props.actions.eventsDiv}
        canvasConfig={canvasConfig}
      />
      <Modal title={workflow.label + (result ? '运行结果' : '案例记录')} open={resultOpen} footer={null}
        onCancel={() => setResultOpen(false)}>
        {result && (
          <>
            <p>{taskId === 'site' ? 'RSI 产物门禁' : '流程状态'}：{reviewStatus(result.status)}</p>
            {result.decisionReason === 'PHYSICAL_REPAIR_NO_PROGRESS' && <p>物理复算没有新增可核验证据，本项保持待核。</p>}
            {result.decisionReason === 'PHYSICAL_RETRY_EXHAUSTED' && <p>物理复算已用完局部重试预算。</p>}
            {result.physicalPatch && (
              <p>
                局部补丁：{patchStatusLabels[result.physicalPatch.status] ?? result.physicalPatch.status}
                {result.physicalPatch.calls !== null && result.physicalPatch.calls > 1 && '（同轮纠正返回格式）'}
              </p>
            )}
            {physicalChecks.length > 0 && (
              <ul aria-label="物理复算">
                {physicalChecks.map((check, index) => (
                  <li key={check.claimId + '-' + index}>
                    {check.claimId} · {physicalStatusLabels[check.status] ?? check.status}
                    {check.expectedValue !== null && ' · ' + check.expectedValue + (check.unit ? ' ' + check.unit : '')}
                    {check.residuals.length > 0 && (
                      <ul>
                        {check.residuals.map((item) => (
                          <li key={item.role + '-' + item.code}>
                            {physicalRoleLabels[item.role] ?? item.role} · {item.code}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {result.grading?.state === 'measured' ? (
              <p>本次评分：{result.grading.score.toFixed(3)}
                {result.grading.points !== null && result.grading.maximum !== null
                  && '（' + result.grading.points + '/' + result.grading.maximum + ' 分）'}</p>
            ) : <p>本次评分：{result.grading?.message ?? '此轮未记录评分。'}</p>}
            {engineering?.constraints && (
              <p>工程约束：{engineering.constraints.satisfied}/{engineering.constraints.total}</p>
            )}
            {engineering?.feasible != null && <p>工程可行性：{engineering.feasible ? '可行' : '未达到可行条件'}</p>}
            {result.schemaOk !== null && <p>交付物回读：{result.schemaOk ? '通过' : '未通过'}</p>}
            {result.ifcCounts && <p>本次生成：{result.ifcCounts.buildings} 个建筑对象，{result.ifcCounts.networks} 条道路与供电线路</p>}
            {result.artifactError && <p>交付物诊断：{result.artifactError}</p>}
            {result.artifactPath && <p style={{ overflowWrap: 'anywhere' }}>交付物：{result.artifactPath}</p>}
            {result.traceId && <p style={{ overflowWrap: 'anywhere' }}>追踪编号：{result.traceId}</p>}
          </>
        )}
        <section aria-label="案例验收记录">
          <h3>案例验收记录（本地 CSV）</h3>
          {!caseFeedback && <p>正在读取案例记录…</p>}
          {caseFeedback?.error && <p>{caseFeedback.error}</p>}
          {caseFeedback?.cases?.length === 0 && <p>CSV 中暂无这道题的案例记录。</p>}
          {caseFeedback?.cases && caseFeedback.cases.length > 0 && (
            <ul>
              {caseFeedback.cases.map(({ id, issue, criteria, status }) => (
                <li key={id}>
                  <p><strong>{id} · {issue}</strong></p>
                  <p>验收判据：{criteria}</p>
                  <p>记录状态：{status}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </Modal>
    </>
  );
};

export default LoginPage;
