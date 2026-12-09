# Merry Christmas · 圣诞快乐

React + TypeScript 重写的圣诞贺卡网页：四幕分镜依次展开，线稿圣诞树逐笔绘制，Canvas 星空与雪花漂浮，12 个圆形相框环绕树随机漂浮，点击或拖入图片即可替换。

## 技术栈

| 层 | 选择 |
| --- | --- |
| 构建 | Vite 8（`base: './'`，产物可放任意子路径） |
| 视图 | React 19 + TypeScript（strict） |
| 动画 | CSS `@keyframes` + CSS 自定义属性（`--d / --dur / --len`） |
| 背景 | 原生 Canvas 2D + `requestAnimationFrame`（命令式，不进 React 状态） |
| 质量 | ESLint（typescript-eslint + react-hooks）+ Vitest |

生产依赖只有 `react` 与 `react-dom`，没有动画库/轮播库/音乐库。可选的第三方库评估与接入步骤见 [docs/dependencies.md](docs/dependencies.md)。

## 快速开始

需要 Node.js `^20.19.0 || >=22.12.0`。

```bash
npm install
npm run dev        # http://localhost:5173
```

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 类型检查 + 产出 `dist/` |
| `npm run preview` | 本地预览构建产物 |
| `npm run typecheck` | 只做 TypeScript 检查 |
| `npm run lint` | ESLint 检查 |
| `npm run test` | Vitest 单元测试 |

## 目录结构

```
christmas/
├─ index.html              # Vite 入口：#root + 四个 CSS link + module script
├─ public/photos/          # 照片，按 01.jpg … 12.jpg 命名
├─ src/
│  ├─ main.tsx / App.tsx   # 挂载与页面组装
│  ├─ config.ts            # 照片数量/路径、分幕时长、时间轴
│  ├─ types.ts             # 配置、粒子、相框定位的类型
│  ├─ components/          # 树、相框、标题、进度点、祝福层、蒙版…
│  ├─ hooks/               # 分幕状态机、Canvas、相框布局、选图
│  ├─ lib/                 # 布局几何、照片列表、样式助手
│  └─ styles/              # base / tree / frames / scenes
├─ docs/
│  ├─ architecture.md      # 渲染分层、数据流、扩展点
│  └─ dependencies.md      # 依赖清单与可选插件/库评估
├─ vite.config.ts          # base './'、端口 5173
└─ vitest.config.ts
```

## 分幕与操作

整段动画拆成四幕，默认自动推进，也可以随时手动切换：

| 幕 | 内容 | 自动停留 |
| --- | --- | --- |
| 序 | 星空、标题逐字、花纹与副标题 | 2400ms |
| 树 | 圣诞树、彩球、铃铛、礼物、顶星依次绘制 | 4600ms |
| 影 | 12 个相框依次飞入，环绕树漂浮 | 4800ms |
| 愿 | 祝福文案、落款与重播按钮；树降饱和作背景 | 停住 |

- **自动**：每幕停留结束后进入下一幕（系统开启「减少动态效果」时不自动推进）。
- **手动**：点击空白处、`→`、`Space`、`Enter` 进入下一幕；`←` 返回上一幕；滚轮上下滚动、手机左右滑动同样有效。
- **进度点**：底部「序 / 树 / 影 / 愿」可直接跳转。
- **重播**：愿幕右下角「重播」回到序幕，重放全部动画并重新随机相框位置。

## 照片

**方式一：按约定命名（推荐）**

把图片放进 `public/photos/`，命名为 `01.jpg`、`02.jpg` …，数量与 `src/config.ts` 的 `photoCount` 一致：

```ts
photoCount: 12,          // 6 / 12 / 18 均可
photoPath: 'photos/',
photoExt: 'jpg',
```

**方式二：直接给数组**

```ts
photos: ['photos/01.jpg', 'photos/family.png', 'photos/trip.jpg'],
```

**方式三：本地选择 / 拖拽（仅当前会话）**

点击任意圆框选择图片，或把图片拖到页面/圆框上；支持一次多张，会依次填入当前及后续空框。本地图片使用 `blob:` URL，替换或离开页面时会释放。

- 相框会被裁成圆形，建议正方形、主体居中的图片。
- 图片缺失或加载失败时显示虚线占位，不会出现破图图标。
- 相框数量 ≤ 6 时左右散点分布；> 6 时按黄金角环绕树分布。

## 自定义

| 位置 | 说明 |
| --- | --- |
| `src/config.ts` → `photoCount` / `photos` | 相框数量与图片列表 |
| `src/config.ts` → `acts` | 每幕的 `auto` 停留毫秒数（0 表示停住） |
| `src/config.ts` → `titleStep` / `frameStep` | 标题逐字与相框入场节奏 |
| `src/config.ts` → `treeBase` | 树体描线的绝对基准（秒） |
| `src/config.ts` → `TIMELINE` | 背景星星、地平线、星环、彩球、顶星的时间点 |
| `src/styles/base.css` → `:root` | 纸张色、墨色、金色、松绿、线条色与缓动曲线 |
| `src/lib/layout.ts` | 相框尺寸、散点/环形分布与碰撞间距 |
| `src/hooks/useBackgroundCanvas.ts` | 星星、微尘、雪花数量与透明度 |

## 部署

```bash
npm run build
# 把 dist/ 整个目录上传到任意静态托管（Nginx / GitHub Pages / Vercel / OSS）
```

`base: './'` 已把资源改为相对路径，`dist/` 可以放在域名根目录或任意子路径。

## 兼容性与已知限制

- 面向现代浏览器（Chrome / Edge / Safari / Firefox 最新版），使用 Canvas 2D、CSS 自定义属性、`aspect-ratio`、`dvh`、`matchMedia`。
- **不能双击 `index.html` 直接打开**：Vite 使用 ES module，`file://` 会被浏览器 CORS 拦截。请用 `npm run dev` / `npm run preview` 或任意静态服务器访问。旧版单页仍可从 git 历史取回，见下节。
- 字体 `Cormorant Garamond` 仍从 Google Fonts 加载。需要完全离线时，按 [docs/dependencies.md](docs/dependencies.md) 的自托管步骤改为本地 `woff2`。
- 移动端照片多（12 张）时相框会缩到约 28px，低于 44px 触摸推荐值；以点击/拖拽为主，可用底部进度点翻幕。

## 从旧版迁移

本仓库从单文件静态版迁移而来，迁移前的完整实现保留在 git 历史中：

```bash
git log --oneline            # 找到 "chore: 归档迁移前的静态多文件版本"
git show v1.0-static:index.html   # 直接查看旧版
git worktree add ../christmas-static v1.0-static   # 或检出到另一个目录运行
```

新旧对应关系与设计取舍见 [docs/architecture.md](docs/architecture.md)。

## 许可

个人贺卡用途，随意修改使用。
