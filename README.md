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

将 `PLE_TASKS_ROOT` 改为前端进程可读的 PLE 题库路径。`RSI_BACKEND_ORIGIN` 指向前端环境可以访问的 Java 服务，在 [前端页面](http://localhost:3000/) 选择题目并运行。LES、填土、景观、估算和 E119 可从页面发起运行，数据中心 IFC 页展示 P10 画布和历史验证证据。模型 Key 由 IDEA 后端运行配置提供。
