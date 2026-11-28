'use client';

import { useEffect, useRef, useState } from 'react';
import VisualDiagram from '@horsecoder/visual-core';
import type { ViewState, VisualCanvasConfig } from '@horsecoder/visual-core';
import Entity from '@/components/StandardModelEntity/wrapper';
import Relation from '@/components/StandardModelLink/wrapper';
import { setView, refreshCanvasLocked } from '@/src/xpages/Login/handler/handler/diagramHandler';
import styles from './page.module.css';

const tasks = [
  { id: 'les', label: 'LES 网格', summary: 'C3 区域适用性待核验，编号 4 审查项保持开放。' },
  { id: 'fill', label: '填土压实', summary: '固定模型回复测试已补入料源和 RFI 079 条件，Item 054 仍开放。' },
  { id: 'landscape', label: '景观 L4', summary: '备忘录已记录 Condition 14 的适用范围，书面认定仍待取得。' },
  { id: 'estimate', label: '工程估算', summary: 'Section 2 图纸对账、逐行金额复算和保函回读。' },
  { id: 'fire', label: 'E119 火灾验证', summary: '双判据复算、实体与来源审计、独立归因审校、交付前内容核对与定向返修。' },
  { id: 'site', label: '数据中心 IFC', summary: '按契约回读、仲裁并定位返修。本地原评分器通过结构和几何层，满足 11/17 项约束，得分 0.324。' },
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
