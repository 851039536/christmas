# 依赖与可选插件说明

## 1. 当前依赖

### 运行时（会打进 `dist/`）

| 包 | 版本 | 体积（gzip） | 许可证 | 用途 |
| --- | --- | --- | --- | --- |
| `react` | 19.3 | 约 3 KB | MIT | 组件与状态 |
| `react-dom` | 19.3 | 约 70 KB | MIT | 浏览器渲染 |
| `solarlunar` | 3.1 | 约 10 KB | ISC | 公历 → 农历换算，驱动农历节日与页眉小字 |

实测构建产物：`dist/assets/index-*.js` 285.4 KB（gzip **90.6 KB**），CSS 25.2 KB（gzip 6.25 KB），HTML 1.6 KB。

> 体积预算：JS ≤ 95 KB gzip，CSS ≤ 7 KB gzip。JS 的 95 KB 里含 `solarlunar` 的约 10 KB；超过时优先检查是否误引入了整包库（例如 `import _ from 'lodash'`）。

### 开发依赖（不进产物）

| 包 | 用途 |
| --- | --- |
| `vite` / `@vitejs/plugin-react` | 开发服务器、构建、JSX 转换 |
| `typescript` / `@types/react` / `@types/react-dom` / `@types/node` | 类型检查 |
| `eslint` / `@eslint/js` / `typescript-eslint` | 代码检查 |
| `eslint-plugin-react-hooks` | Hooks 规则（含 effect 依赖、清理遗漏） |
| `eslint-plugin-react-refresh` | 保证组件文件可热更新 |
| `vitest` | 日历 / 随机 / 每日计划 / 布局与相框风格 / 文件名清洗 / EXIF / 背景配方 / 节日 / 路由解析 / 照片分组的单元测试 |
| `exifr` | 构建期与开发上传时读取照片拍摄日期（EXIF），只在 Node 侧运行 |

全部为 MIT / Apache-2.0 / ISC，可商用。`package-lock.json` 已提交，保证安装可复现。

> `solarlunar` 的 `package.json` `exports` 没带 `types` 条件，`moduleResolution: bundler` 解析不到顶层 `types` 字段，所以 `src/typings/solarlunar.d.ts` 补了一份本地声明（只声明实际用到的 API）。上游修好后可删除。

> `exifr` 只被 `vite-plugin-photos.ts` 与测试引用，不会进入浏览器 bundle；`src/` 下的组件不要 import 它。

## 2. 为什么运行时只有 react + solarlunar

| 需求 | 现有实现 | 结论 |
| --- | --- | --- |
| 描线/弹入/漂浮动画 | CSS `@keyframes` + `stroke-dashoffset` + `--draw-*` / `--enter-delay` 变量 | 已经是最省性能的方案，不需要动画库 |
| 背景粒子 | 原生 Canvas 2D，约 120 个粒子 | GSAP/three.js 只会增加体积 |
| 相框排布 | 自写模板 + 碰撞检测（`src/lib/layout.ts`） | 逻辑约 300 行，引入库反而难定制 |
| 照片管理 | 开发模式 Vite 中间件写盘 + 生成清单 | 不需要上传库或后端 |
| 拍摄日期 | 构建期 `exifr`（devDependency） | 浏览器端不需要 EXIF 库 |
| 农历节日 | 运行时 `solarlunar`（ISC，gzip 约 10 KB） | 手写 1900–2100 农历表易错、难维护；引库后闰月与廿九/三十由库保证 |
| 入场与重播 | `body.live` / `body.scene-on` + `runId` 重挂 | 单页没有分幕，不需要状态机或动画库 |
| 日期路由 | `?date=` 查询参数 + hash 路由 | 不需要 React Router |

## 3. 可选库评估

以下库**当前未安装**。需要新功能时再按表接入，不要一次性全加。

| 库 | 体积（gzip） | 什么时候值得加 | 注意事项 |
| --- | --- | --- | --- |
| `gsap` | 约 23 KB（core） | 需要复杂时间轴编排、滚动驱动、逐帧补间，或动画要能被代码暂停/倒放 | 与现有 `--enter-delay` 时间轴二选一，避免两套时间源；用 `gsap.context()` / `useGSAP()` 在卸载时 `revert()` |
| `howler` | 约 7 KB | 背景音乐、音效 | 必须用户手势后播放；提供静音按钮；`prefers-reduced-motion` 不等于静音偏好，不要自动开声音 |
| `swiper` | 约 15 KB | 想把每页 1–3 张照片做成可翻阅的相册层 | 只按需引入 `swiper/react` 与所需模块，不要整包；点击照片放大时要限定在弹层内，别让滑动冒泡到页面 |
| `framer-motion` | 约 30 KB | 需要 React 声明式布局动画（共享元素、拖拽重排） | 与 CSS 动画重叠度高，本项目暂不需要 |
| `three.js` | 150 KB+ | 想要 3D 四季主景/粒子 | 会显著增加首屏与移动端成本；需要单独做降级（WebGL 不可用时回退到当前 Canvas） |
| `zustand` | 约 1 KB | 状态跨多层组件且频繁更新 | 目前状态集中在 `CardPage`，一个 `runId` 足够，不需要状态库 |

### 接入示例：GSAP

```bash
npm i gsap
```

```tsx
// 只对"需要代码控制"的部分用 GSAP，DOM 结构仍由 React 渲染
import { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';

export function Wish() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.wish p', { y: 18, opacity: 0, stagger: 0.12, duration: 0.8 });
    }, ref);
    return () => ctx.revert();
  }, []);
  return <div className="wish" ref={ref}>…</div>;
}
```

### 接入示例：Howler（背景音乐）

```bash
npm i howler
```

```ts
import { Howl } from 'howler';

const music = new Howl({ src: ['audio/jingle.mp3'], loop: true, volume: 0.35 });

// 必须在用户手势里调用，例如「重播」按钮
export function playMusic() {
  if (!music.playing()) music.play();
}
```

音频文件放 `public/audio/`，构建后原样输出。记得加一个静音/暂停按钮，并在 `visibilitychange` 时暂停。

## 4. 引入第三方库的规范

1. **先算体积**：新增依赖后跑 `npm run build`，对比 `dist/assets/*.js` 的 gzip 变化，超过预算要在 PR 说明理由。
2. **按需引入**：`import { Howl } from 'howler'` 而不是整包；大库用 `await import('three')` 做懒加载，别拖慢首屏。
3. **只在必要时接管 DOM 动画**：CSS 已经能做的（描线、淡入、漂浮）继续用 CSS，避免两套时间轴互相打架。
4. **卸载要清理**：GSAP 用 `ctx.revert()`，音频 `unload()`，Canvas/定时器/监听器在 effect 的 cleanup 里释放。StrictMode 会挂载两次，漏清理会立刻暴露。
5. **尊重减少动效**：`prefers-reduced-motion: reduce` 时不要用库绕过 CSS 的 `animation: none`，应在 JS 里也跳过动画。
6. **许可证**：只选 MIT / Apache-2.0 / BSD 等宽松许可；引入前确认 `package.json` 的 `license` 字段。

## 5. 字体自托管（去掉 Google Fonts 外链）

当前 `index.html` 引用了 Google Fonts 的 `Cormorant Garamond`。需要离线可用时：

1. 从 [google-webfonts-helper](https://gwfh.mranftl.com/fonts) 或 `@fontsource/cormorant-garamond` 取 `woff2`（300 / 400 / 500 与 italic 300 四个字重）。
2. 放到 `public/fonts/`，例如 `cormorant-garamond-400.woff2`。
3. 在 `src/styles/base.css` 顶部加：

```css
@font-face{
  font-family:"Cormorant Garamond";
  src:url("/fonts/cormorant-garamond-400.woff2") format("woff2");
  font-weight:400;font-style:normal;font-display:swap;
}
```

4. 删除 `index.html` 里三条 `fonts.googleapis.com` / `fonts.gstatic.com` 的 `preconnect` 与 `stylesheet`。

`document.fonts.ready` 的重新测量逻辑（`src/components/CardPage.tsx`）对本地字体同样生效。
