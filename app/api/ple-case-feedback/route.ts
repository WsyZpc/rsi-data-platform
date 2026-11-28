import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { pleReviewTasks } from '@/src/flows/ple-review';
import type { PleCaseFeedback } from '@/src/flows/ple-review';

export const runtime = 'nodejs';

const columns = ['编号', '任务 ID', '可核验问题', '通过判据', '最新核验状态'] as const;
const headers = { 'Cache-Control': 'no-store' };

function csvRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let closed = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (char === ',' || char === '\n' || char === '\r') {
      row.push(cell);
      cell = '';
      closed = false;
      if (char !== ',') {
        rows.push(row);
        row = [];
        if (char === '\r' && text[i + 1] === '\n') i++;
      }
    } else if (char === '"' && !cell && !closed) {
      quoted = true;
    } else if (closed || char === '"') {
      throw new Error('Invalid CSV field');
    } else {
      cell += char;
    }
  }
  if (quoted) throw new Error('Unclosed CSV field');
  if (cell || row.length || closed) rows.push([...row, cell]);
  return rows;
}

function statusWithoutPoints(status: string) {
  return status
    .replace(/\s*(?:[；;，,]\s*)?(?:#\d+\s*)?\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?/g, '')
    .replace(/（\s*）|\(\s*\)/g, '')
    .trim();
}

async function readCaseCsv() {
  const csv = process.env.PLE_CASE_FEEDBACK_CSV ??
    resolve('../ple-research/results/evidence/week02/周任务_10条修复对照.csv');
  return readFile(csv, 'utf8');
}

export async function GET(request: Request) {
  const selected = new URL(request.url).searchParams.get('task');
  const task = selected === 'site' ? 'data-center-site-model'
    : Object.entries(pleReviewTasks).find(([key]) => key === selected)?.[1].taskId;
  if (!task) return Response.json({ message: '请选择已配置的任务。' }, { status: 400, headers });

  try {
    const [labels, ...rows] = csvRows((await readCaseCsv()).replace(/^\uFEFF/, ''));
    const indices = columns.map((label) => labels?.indexOf(label) ?? -1);
    if (indices.includes(-1)) throw new Error('Missing CSV columns');
    const cases: PleCaseFeedback[] = rows.flatMap((row) => {
      const [id, taskId, issue, criteria, status] = indices.map((index) => row[index]?.trim() ?? '');
      const match = /^P(0[1-9]|10)$/.exec(id);
      return taskId === task && match ? [{
        id: `case${Number(match[1])}`, issue, criteria, status: statusWithoutPoints(status),
      }] : [];
    });
    return Response.json({ cases }, { headers });
  } catch {
    return Response.json({ message: '无法读取本地案例 CSV，请检查 PLE_CASE_FEEDBACK_CSV 和表头。' }, { status: 503, headers });
  }
}
