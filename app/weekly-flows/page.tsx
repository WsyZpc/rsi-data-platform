'use client';

import { useEffect, useRef, useState } from 'react';
import VisualDiagram from '@horsecoder/visual-core';
import type { ViewState, VisualCanvasConfig } from '@horsecoder/visual-core';
import Entity from '@/components/StandardModelEntity/wrapper';
import Relation from '@/components/StandardModelLink/wrapper';
import { setView, refreshCanvasLocked } from '@/src/xpages/Login/handler/handler/diagramHandler';
import styles from './page.module.css';

const tasks = [
  { id: 'les', label: 'LES 网格', summary: '默认复核原始证据并导出回读。显式配置可进入通用物理复算和局部修订。' },
  { id: 'fill', label: '填土压实', summary: '提取必查项，逐检测点核验料源、批准条件和处置，按缺口回修并回读 Word。' },
  { id: 'landscape', label: '景观 L4', summary: '提取带出处的必查项，核验条款、树量和报审时序，保留待定条件并回读 Word。' },
  { id: 'estimate', label: '工程估算', summary: '锁定图纸计量和单价，保留已核验记录并回修未决清单行。' },
  { id: 'fire', label: 'E119 火灾验证', summary: '双判据复算、独立归因审校、内容核对和定向返修，通信暂停时保留断点。' },
  { id: 'site', label: '数据中心 IFC', summary: '按人工布置方案和题库原始模板生成 IFC，经 RSI 回读和仲裁后提交本地评分。' },
];
const config: VisualCanvasConfig = {
  toolbarConfig: [],
  elementConfig: { components: { model: { component: Entity, minSize: { width: 208, height: 70 } } } },
  linkConfig: { components: { relation: { component: Relation, hasArrow: true, showName: true } } },
  globalConfig: { gridSize: 25 },
};

function NativeCanvas({ view }: { view: ViewState }) {
  const ref = useRef<React.ComponentRef<typeof VisualDiagram>>(null);
  useEffect(() => {
    refreshCanvasLocked(ref, false);
    setView(ref, view);
  }, [view]);
  return <VisualDiagram ref={ref} canvasConfig={config} />;
}

export default function WeeklyFlows() {
  const [task, setTask] = useState(tasks[0]);
  const [edit, setEdit] = useState(false);
  const [view, setDiagram] = useState<ViewState | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const initial = tasks.find(t => t.id === new URLSearchParams(window.location.search).get('task'));
    if (initial) setTask(initial);
  }, []);
  useEffect(() => {
    const abort = new AbortController();
    setDiagram(null);
    setError('');
    fetch('/weekly-flow-assets/' + task.id + '.json', { signal: abort.signal })
      .then(response => { if (!response.ok) throw new Error(); return response.json(); })
      .then(data => { if (!abort.signal.aborted) setDiagram(data); })
      .catch(() => { if (!abort.signal.aborted) setError('画布数据加载失败，请刷新重试。'); });
    return () => abort.abort();
  }, [task]);
  return <main className={styles.page}>
    <header className={styles.header}>
      <h1>人工编排画布</h1>
      <nav aria-label="题目">{tasks.map(t =>
        <button key={t.id} aria-pressed={task.id === t.id} onClick={() => {
          setTask(t);
          window.history.replaceState(null, '', '?task=' + t.id);
        }}>{t.label}</button>)}</nav>
      <button onClick={() => setEdit(!edit)}>{edit ? '返回全图' : '在 RSI 画布中查看'}</button>
      <a href={'/weekly-flow-assets/' + task.id + '.png'} download>下载图片</a>
    </header>
    {edit ? <section className={styles.canvas} aria-label={task.label + '节点与连线'}>
      {error ? <p role="alert">{error}</p> : view?.id === task.id ?
        <NativeCanvas key={task.id} view={view} /> : <p>正在加载画布…</p>}
    </section> : <section className={styles.overview}>
      <img src={'/weekly-flow-assets/' + task.id + '.png'} alt={task.label + '编排结构。' + task.summary} />
    </section>}
  </main>;
}
