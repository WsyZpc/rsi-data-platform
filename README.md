# RSI 前端项目

基于 [上游前端项目](https://github.com/ymxiong/rsi-flow-platform) 的 `a82a93a`。页面用于选择题目、查看编排并调用本机 RSI 后端，运行结果显示路由、修订和产物信息。

## 画布依赖

[上游 rsi-flow-visual](https://github.com/ymxiong/rsi-flow-visual/tree/43b8f53) 的 `0.3.12` 构建产物已随前端放在 [vendor/visual-core](vendor/visual-core/)，由 pnpm 锁文件引用。克隆前端后即可直接安装依赖。

## 首次运行

先按[后端启动指南](https://github.com/WsyZpc/rsi-data-spring-boot/blob/main/README.md#windows-首次启动)在 IDEA 启动后端，确认 [后端 API 文档](http://127.0.0.1:18080/v2/api-docs) 可以打开。前端使用 **Node 24 和 pnpm 10**。下面以 Windows PowerShell 为例，前后端从同一台 Windows 机器读同一份 PLE 题库。

### 安装依赖并指向后端

若尚未安装 pnpm，可先执行 `npm install --global pnpm@10`。克隆前端并安装依赖。

```powershell
git clone https://github.com/WsyZpc/rsi-data-platform.git
cd rsi-data-platform
node --version
pnpm --version
pnpm install --frozen-lockfile
```

在前端仓库根目录创建 `.env.local`，将示例题库路径换成自己的路径。

```dotenv
RSI_BACKEND_ORIGIN=http://127.0.0.1:18080
PLE_TASKS_ROOT=C:/ple/data/tasks
```

`RSI_BACKEND_ORIGIN` 填后端服务器的基础地址，HTTP 端口与 IDEA 的 `--server.port` 一致。`PLE_TASKS_ROOT` 指向包含各题 ID 子目录的目录，与后端 `PLE_TASK_ROOT` 对应到同一份数据。模型 Key 由 Java 后端读取。

### 启动页面并确认跑通

```powershell
pnpm dev
```

1. 打开 [前端首页](http://localhost:3000/)。如果终端显示其他端口，以终端输出的地址为准。
2. 首次联调选「LES 网格分辨率 → 运行」。使用本仓库默认配置时，后端按题库原始证据生成 Word，可以在无模型 Key 和无 Docker 的情况下检查交付链路。
3. 在「查看本次结果」确认本次交付物路径、回读状态和追踪编号，到返回路径打开文件。运行需要模型的题目之前，先在 IDEA 配好自己的模型接口。

六题均可从页面运行。第六题「数据中心 IFC」读取 `p6_002` 原始题库和[人工布置配置](src/flows/data-center-site-model.json)，每次生成一份新的 `model.ifc`，再返回回读状态和交付物路径。生成与回读可在未配置模型 Key 和 Docker 时运行。启用自动评分后，页面另外显示工程可行性、约束满足项和分数。

### 前端在 WSL、后端在 Windows

如果题库按后端指南解压在 WSL 的 Linux 目录，建议在 WSL 中启动前端。安装依赖和 `pnpm dev` 的命令相同。将 `.env.local` 里的 `PLE_TASKS_ROOT` 改为 WSL 绝对路径，例如 `/home/你的WSL用户名/ple-week02/data/tasks`。在 WSL 中用下面的命令确认能访问同一后端。

```bash
curl --noproxy '*' -fsS http://127.0.0.1:18080/v2/api-docs > /dev/null
```

如果 Windows 浏览器能打开 API 文档、WSL 的 `curl` 却连不上，将 `RSI_BACKEND_ORIGIN` 改为 WSL 可访问的 Windows 主机地址，保留后端的实际端口。修改 `.env.local` 后重启 `pnpm dev`。

| 页面现象 | 先检查 |
| --- | --- |
| 无法读取本地题面或材料 | `PLE_TASKS_ROOT/<任务 ID>/instruction.md` 及该题的 `environment` 目录是否存在，前端进程能否读取 |
| 首次打开首页时终端提示 `next/font` 下载失败 | 前端首次编译会获取 Geist 字体，检查启动 `pnpm dev` 的环境能否访问 Google Fonts |
| 连接 RSI 后端失败 | 从启动前端的环境访问 `/v2/api-docs`，核对 `.env.local` 的地址、端口和 IDEA 启动日志 |
| HTTP 700，后端提示流程未找到 | 在 IDEA 中重新构建并重启提交版 `rsi-flow-spring-boot`，确认前端没有连到旧实例 |
| 本次评分未配置 | 交付物和回读结果仍可查看，可按[案例验收记录](#查看案例验收记录)对照 CSV 人工查验 |

## 可选的自动评分

按后端仓 README 在 Ubuntu 或 WSL 安装固定版本的评分工具和 Docker。要从页面自动评分，使用能访问 Docker 和评分工具的 Ubuntu 或 WSL 终端启动前端，并在同一终端设置以下变量。

| 变量 | 用途 |
| --- | --- |
| `PLE_SCORER_SCRIPT` | 后端仓中 `scripts/score_ple_artifact.py` 的绝对路径 |
| `PLE_EVAL_KIT` | 固定版本 PLE 工具的绝对路径 |
| `PLE_SCORE_ARTIFACT_ROOT` | 评分进程可读的后端交付父目录，Windows 后端默认使用用户目录下的 `ple-submissions`，从 WSL 使用对应的挂载路径 |
| `PLE_TASKS_ROOT` | 带各题 `task.toml` 和 `tests/` 的 PLE 任务目录 |
| `JUDGE_BASE_URL`、`JUDGE_MODEL`、`JUDGE_API_KEY` | 评分模型配置，保存在本机环境变量 |

运行接口会在后端返回交付物后调用评分脚本。页面显示「本次实测」或「本次未测得分数」，并保留原运行反馈和交付物路径。评分记录默认保存在 `~/ple-score-runs`，可用 `PLE_SCORE_RUNS_DIR` 修改。若 Python 环境位于其他位置，用 `PLE_SCORER_PYTHON` 设置解释器的绝对路径。

## 查看案例验收记录

点击「查看案例记录」可查看该题的历史案例和验收判据。从[研究仓下载对照 CSV](https://github.com/WsyZpc/ple-research/blob/main/results/evidence/week02/%E5%91%A8%E4%BB%BB%E5%8A%A1_10%E6%9D%A1%E4%BF%AE%E5%A4%8D%E5%AF%B9%E7%85%A7.csv)，在前端 `.env.local` 添加 `PLE_CASE_FEEDBACK_CSV`，填写文件的本机绝对路径，例如：

```dotenv
PLE_CASE_FEEDBACK_CSV=C:/ple/ple-research/results/evidence/week02/周任务_10条修复对照.csv
```

没有配置 Docker 时，可用本次交付物按 CSV 的「任务 ID」和「通过判据」逐条核验，并把本次 PLE 分数记为「未自动评分」。

## 其他仓库

- [后端仓库](https://github.com/WsyZpc/rsi-data-spring-boot)
- [研究报告与案例证据](https://github.com/WsyZpc/ple-research)
