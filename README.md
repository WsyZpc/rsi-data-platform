# RSI 前端项目

基于 [上游前端项目](https://github.com/ymxiong/rsi-flow-platform) 的 `a82a93a`。页面用于选择题目、查看编排并调用本机 RSI 后端，运行结果显示路由、修订和产物信息。

## 准备画布依赖

本项目通过 `file:../rsi-flow-visual` 引用上游画布组件。在 WSL 中先切换到 Node 24，再从前端项目目录执行以下命令。画布组件保持在同级目录，固定到已测试的上游版本。

```bash
nvm use 24
git clone https://github.com/ymxiong/rsi-flow-visual.git ../rsi-flow-visual
git -C ../rsi-flow-visual checkout 43b8f53
(
  cd ../rsi-flow-visual
  npx --yes yarn@1.22.22 install --frozen-lockfile
  npx --yes yarn@1.22.22 build:lib
)
```

如果同级已有该版本的画布框架且 `dist/index.js` 已构建，可以直接安装前端。

## 安装并运行

使用 Node 24 和 pnpm 10。从前端根目录执行：

```bash
pnpm install --frozen-lockfile
RSI_BACKEND_ORIGIN=http://127.0.0.1:18080 \
PLE_TASKS_ROOT="$HOME/ple_harness/data/tasks" \
pnpm dev
```

将 `PLE_TASKS_ROOT` 改为前端进程可读的 PLE 题库路径。`RSI_BACKEND_ORIGIN` 指向前端环境可以访问的 Java 服务，在 [前端页面](http://localhost:3000/) 选择题目并运行。LES、填土、景观、估算和 E119 可从页面发起运行，数据中心 IFC 页展示 P10 画布和历史验证证据。模型 Key 由 IDEA 后端运行配置提供。
