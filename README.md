# RSI 前端项目

基于 [上游前端项目](https://github.com/ymxiong/rsi-flow-platform) 的 `a82a93a`。页面用于选择题目、查看编排并调用本机 RSI 后端，运行结果显示路由、修订和产物信息。

## 画布依赖

[上游 rsi-flow-visual](https://github.com/ymxiong/rsi-flow-visual/tree/43b8f53) 的 `0.3.12` 构建产物已随前端放在 [vendor/visual-core](vendor/visual-core/)，由 pnpm 锁文件引用。克隆前端后即可直接安装依赖。

## 安装并运行

使用 Node 24 和 pnpm 10。从前端根目录执行：

```bash
nvm use 24
pnpm install --frozen-lockfile
RSI_BACKEND_ORIGIN=http://127.0.0.1:18080 \
PLE_TASKS_ROOT="$HOME/ple_harness/data/tasks" \
pnpm dev
```

将 `PLE_TASKS_ROOT` 改为前端进程可读的 PLE 题库路径。`RSI_BACKEND_ORIGIN` 指向前端环境可以访问的 Java 服务，在 [前端页面](http://localhost:3000/) 选择题目并运行。LES、填土、景观、估算和 E119 可从页面发起运行，数据中心 IFC 页展示 P10 画布和历史验证证据。运行模型的 Key 由 IDEA 后端运行配置提供。

## 点击运行后返回本次评分

按后端仓 README 安装固定版本的评分工具和 Docker。启动前端前，在同一终端设置以下变量。

| 变量 | 用途 |
| --- | --- |
| `PLE_SCORER_SCRIPT` | 后端仓中 `scripts/score_ple_artifact.py` 的绝对路径 |
| `PLE_EVAL_KIT` | 固定版本 PLE 工具的绝对路径 |
| `PLE_SCORE_ARTIFACT_ROOT` | 评分进程可读的后端交付父目录，Windows 后端默认使用用户目录下的 `ple-submissions`，从 WSL 使用对应的挂载路径 |
| `PLE_TASKS_ROOT` | 带各题 `task.toml` 和 `tests/` 的 PLE 任务目录 |
| `JUDGE_BASE_URL`、`JUDGE_MODEL`、`JUDGE_API_KEY` | 评分模型配置，保存在本机环境变量 |

运行接口会在后端返回交付物后调用评分脚本。页面显示「本次实测」或「本次未测得分数」，并保留原运行反馈和交付物路径。评分记录默认保存在 `~/ple-score-runs`，可用 `PLE_SCORE_RUNS_DIR` 修改。若 Python 环境位于其他位置，用 `PLE_SCORER_PYTHON` 设置解释器的绝对路径。

## 查看案例验收记录

点击「查看案例记录」或打开本次运行结果，页面按任务读取本地 CSV，显示对应的 `case1–case10`、验收判据和记录状态。可用 `PLE_CASE_FEEDBACK_CSV` 明确指定 `周任务_10条修复对照.csv`。使用独立前端仓时，请将它指向研究说明仓中 `results/evidence/week02/周任务_10条修复对照.csv`。CSV 记录包含此前的核验结果，页面实时评分以本次提交的整题交付物为准。

## 其他仓库

- [前端应用](https://github.com/WsyZpc/rsi-data-platform)
- [后端应用](https://github.com/WsyZpc/rsi-data-spring-boot)
- [研究说明、案例 CSV 和复跑证据](https://github.com/WsyZpc/ple-research)
