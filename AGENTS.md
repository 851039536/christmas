# AGENTS.md

本文件为在此仓库工作的编码代理提供项目约定与架构指引。详细行为说明见 `README.md`，数据流与模块边界见 `docs/architecture.md`。

## 项目概览

- React 19 + TypeScript + Vite 8 的四季贺卡单页应用，哈希路由，无后端。
- 页面内容由日期决定且同日稳定：日期种子在「主景模板 × 照片布局 × 抽图 × 背景配方 × 动画参数」之间做确定性组合。
- 需要 Node `^22.12.0 || >=24.0.0`。
- 验证顺序与 CI 一致：lint → typecheck → test → build。

## 常用命令

```bash
npm install
npm run dev          # 本地开发，默认 5173；同时同步照片清单
npm run check        # typecheck + lint + 全部单测，提交前运行
npm run typecheck
npm run lint
npm run test
npm run test:watch
npm run build        # tsc --noEmit + vite build，输出到 dist/
```

单个测试文件、按名称筛选、单个文件 lint：

```bash
npm run test -- src/__tests__/math.test.ts
npm run test -- src/__tests__/photos.test.ts -t "syncManifest"
npx eslint src/components/UploadPage.tsx
```

测试必须通过 `npm run test`（内部是 `scripts/run-vitest.mjs`）。该包装脚本会在 Windows 上把工作目录盘符转为大写，绕过 Vitest 5 的路径大小写解析问题；不要直接调用 `npx vitest`。

## 架构要点

### 分层

- `src/lib/`：无 React 依赖的纯逻辑（日历、布局、抽图、照片索引、场景几何、统计、文案等）。单测在 `src/__tests__/`，只覆盖这一层。
- `src/hooks/`：浏览器与生命周期副作用（路由、换页状态机、Canvas 循环、媒体查询、视差）。
- `src/components/`：结构与一次性计算，把结果写入 CSS 变量或 SVG 属性；`scenes/templates/` 是四季主景数据。
- `src/styles/`：所有时间线动画。React 通过 `body` 状态类和 CSS 变量驱动，不逐帧改状态。
- `src/config.ts`：主题、断点、动画时长、故事节奏、照片轮换等常量的唯一来源。
- `src/types.ts`：跨模块共享类型。

### 渲染与动画

- 每日内容和随机结果走种子随机流（`hashSeed` + `mulberry32`，见 `src/lib/random.ts`）。每日路径不要引入 `Math.random()` 或当前时间，否则会破坏「同日稳定、隔日微变」。
- 单页时间线由 CSS `@keyframes` 负责，`TIMELINE`、`PAGE_MOTION`、`STORY`、`PHOTO_SWAP`、`TREE_FINALE` 等常量通过 CSS 变量传给样式，JS 与 CSS 不各自维护一份时长。
- `useBackgroundCanvas` 与终章画笔在 effect 闭包内保存 rAF 状态，不把每帧粒子写入 React state。
- 整页交接由 `usePageTransition` 维护唯一可见页面：遮罩盖满后再替换页面，避免双页面争抢 Canvas 和布局。
- 冬季（12–2 月）进入 `WinterStoryPage` 的 8 幕故事与 `FinaleTree` 终章；春、夏、秋是单页主景加浮动相框。

### 照片管线

- 照片文件在 `public/photos/`；`vite-plugin-photos.ts` 在 dev/build 时同步清单 `src/generated/photos.json`（含 `files` 与 `items`），不要手改该文件。
- 上传、改归属日期、删除只在开发模式可用；`vite-plugin-photos.ts` 暴露 `/api/photos` 的 POST/PATCH/DELETE，生产构建只读。
- 拍摄日期优先级与手动覆盖记录见 `docs/architecture.md` 第 5 节；手动覆盖存放在 `public/photos/.photo-days.json`。
- 清单相关测试位于 `src/__tests__/photos.test.ts`，会操作临时目录并覆盖同步、手动日期、批量删除。

### 飞牛 fnOS 打包

- `server/` 是只读静态服务（Node 原生 HTTP/FS，不依赖 React），`tsc -p tsconfig.server.json` 输出到 `dist/server/`；Vite 产出到 `dist/web/`。`npm run build` 只需 Node，不要引入 Bun 作为构建前置。
- 默认包 `pack-fnos.bat` / `node scripts/pack-fnos.mjs` 可在 Windows 运行（依赖 `bunjs`）；AOT 包 `node scripts/pack-aot.mjs` 只能在 x86_64 Linux 构建（Bun 1.5 `--aot --trim` 不能跨平台）。
- 服务端相对导入带 `.js` 扩展名（`tsconfig.server.json` 输出 ESM 直接给 Node/Bun 运行）；`vite-plugin-photos` 只在构建时生成清单，飞牛端不提供写接口，照片随包只读。
- 打包产物与缓存目录 `artifacts/`、`.fnpack-bin/` 都被 git 忽略，不要手改。打包脚本用 `verify-fpk.mjs` 校验两种互斥服务端布局（`index.js`+`healthcheck.js` 或 AOT `index`）。
- 路径、环境变量与真机验收清单见 `docs/fnos-packaging.md`；服务端纯逻辑改动补 `src/__tests__/server.test.ts` 并跑 `npm run smoke:dist`（Windows 用命名管道，Unix 用临时 Socket）。

## 仓库约定

- 注释使用中文，解释约束、时序原因或非显然设计，不复述代码。行为变化时同步修正 `README.md` 和 `docs/architecture.md`，不要留下过期描述。
- `eslint.config.js` 强制：禁止 `console`（`scripts/` 除外）、`import type`、不允许未处理的 Promise。不要为通过检查而引入无说明的禁用注释。
- 新纯逻辑放 `src/lib/` 并补单测；组件与 hook 里只留渲染和副作用。不要新增依赖或 lint 规则来解决局部问题。
- Canvas、动画和随机流对调用顺序敏感：重构时保持随机流调用次数、绘制顺序、时长与 DOM/class 命名不变。
- 配置型文件 `vite.config.ts`、`vite-plugin-photos.ts` 内部导入带 `.ts` 扩展名（`allowImportingTsExtensions` 已开启），以兼容 Vite 原生配置加载器；保持这一写法。
- 不手改 `dist/`、`node_modules/`、`.artifacts/`、`.playwright-cli/` 与 `src/generated/photos.json`。`dist/` 是构建产物；后两者是本地截图与调试产物。
- 目前没有组件测试或浏览器 e2e，vitest 运行在 node 环境。改动交互、Canvas、布局或路由后，除 `npm run check` 外还需运行 `npm run dev` 人工检查相关页面（含窄屏与「减少动态效果」）。
