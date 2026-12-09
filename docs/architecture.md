# 架构说明

## 1. 三层分工

```
┌─────────────────────────────────────────────────────────┐
│ React：只负责结构                                        │
│ App / Masthead / TreeScene / PhotoFrames / ActNav …      │
│ 每幕只渲染一次结构，相框位置一次性算好后写入 style        │
└───────────────┬─────────────────────────┬───────────────┘
                │ body class / CSS 变量    │ style 里的 --d/--rot/--bob
┌───────────────▼───────────────┐ ┌───────▼───────────────┐
│ CSS：负责所有"时间线动画"     │ │ Canvas：负责背景粒子   │
│ body.live / tree-on /         │ │ 一个 rAF 循环，状态在  │
│ frames-on / wish-on           │ │ effect 闭包里，不进    │
│ @keyframes draw/pop/starIn…   │ │ React state            │
└───────────────────────────────┘ └───────────────────────┘
```

**为什么保留 body class 而不是把状态放到 React 里？**

四个幕的显隐、描线、弹入、漂浮全部写在 CSS 里，选择器是 `body.tree-on .draw { animation: … }` 这种形式。把 class 继续挂在 `body` 上，等于原样复用整套已验证的动画，不需要给每条选择器加 `:global()`，也不会因为 React 重渲染打断 CSS 动画。

`useBodyActClasses` 复刻了旧版 `setFlag()` 的关键技巧：

```ts
body.classList.remove(cls);
void body.offsetWidth; // 强制回流，让同一个类再次添加时动画重新播放
body.classList.add(cls);
```

重播时通过 `runId` 让四个类全部重来一次。

**为什么 Canvas 不放进 React state？**

背景每帧要更新几十个粒子。如果粒子放 state，60fps 就是每秒 60 次整棵树的重渲染。现在的做法是：`useBackgroundCanvas` 在 `useEffect` 里建立闭包状态（星星/微尘/雪花数组、DPR、时间基准），动画循环只操作 Canvas，React 完全不知道每帧发生了什么。卸载时 `cancelAnimationFrame` + 置 `running = false`，所以在 StrictMode 双挂载下也只有一个循环（实测 `clearRect` 约 60 次/秒）。

## 2. 数据流

```
CONFIG.acts ──► useSceneMachine ──► index / act / veilOn
                      │
                      ├─► useBodyActClasses：body.dataset.act + 四个状态类
                      ├─► onActChange ──► useBackgroundCanvas.setAct（愿幕雪花加速）
                      └─► onReplay ──► canvas.reset() + relayout()

CONFIG.photoCount ──► photoEntries() ──► sources[]
                                            │
TreeScene 的 svg ref ──► useFrameLayout ──► placements[] ──► PhotoFrame.style
masthead/foot ref ────►      （测量 → 布局纯函数 → 一次 setState）
```

## 3. 各模块职责

| 文件 | 职责 | 迁移自 |
| --- | --- | --- |
| `hooks/useSceneMachine.ts` | 分幕状态机：自动推进、蒙版转场、点击/键盘/滚轮/滑动、重播 | `js/scenes.js` |
| `hooks/useBodyActClasses.ts` | 把幕状态同步成 body 类，负责动画重启 | `js/scenes.js` 的 `setFlag` |
| `hooks/useBackgroundCanvas.ts` | Canvas 星空/地平线/星环/微尘/雪花，DPR 与 resize | `js/background.js` |
| `hooks/useFrameLayout.ts` | 量树、页眉、页脚，调用布局函数并写入 state | `js/photos.js` 的 `placeFrames` |
| `lib/layout.ts` | 纯几何：`computeFrameSize` / `placeScatter` / `placeRing` | `js/photos.js` 96-253 |
| `hooks/usePhotoPicker.ts` | 约定列表、本地选图、拖拽、blob 释放 | `js/photos.js` 交互部分 |
| `lib/timing.ts` | 绝对时间轴 → 本幕相对延迟（`delay - treeBase`） | `js/main.js` 的 `rebaseDelays` |
| `lib/svg.ts` | 描线长度 `getTotalLength()` → `--len` | `js/main.js` |
| `components/DrawPath.tsx` | `<path>/<circle>` 描线包装，统一写 `--d/--dur` | `index.html` 内联 style |

## 4. 相框布局

- 数量 ≤ 6：左右两列散点，随机 240 次尝试 + 碰撞间距 20px，失败后第二轮全屏试探，最后兜底网格。
- 数量 > 6：按黄金角 `π(3-√5)` 沿内外两层椭圆环绕，拒绝与树包围盒、已放置相框相交的候选；仍失败则贴树两侧排两列。
- 所有随机只发生在**一次布局**里（播放、resize、字体加载完成），不参与每帧渲染。
- `rng` 作为参数注入，单元测试用固定种子验证"不越界、不重叠、不压树"。

相框最终样式：

```tsx
style={{
  width: size, left: x, top: y,
  '--rot': `${rot}deg`,   // 静态倾角
  '--fx': `${fx}px`,      // 入场位移
  '--fy': `${fy}px`,
  '--bob': `${bob}s`,     // 漂浮负延迟，错开相位
  '--d': `${delay}s`      // 依次入场
}}
```

## 5. 扩展指南

### 新增一幕

1. `src/config.ts` 的 `acts` 追加 `{ id, label, auto }`（`id` 需同步到 `ActId`）。
2. 若需要新的显隐状态，在 `useBodyActClasses` 的 `wanted` 里加 `'xxx-on': index >= N`，并在 CSS 用 `body.xxx-on` 控制。
3. 若需要新的时间点，加进 `TIMELINE`，再用 `relDelay()` 写进元素。

### 改相框数量

只改 `photoCount`（6 / 12 / 18）。布局函数按数量自动切换散点/环形，无需改代码。

### 换主题色

改 `src/styles/base.css` 的 `:root` 变量。注意 Canvas 里的颜色（`useBackgroundCanvas.ts` 中的 `#a08a5e`、`#8c7d63`、`#6f7883`、`#77808c` 与 `rgba(...)`）是独立硬编码的，换色时需同步。

### 加背景音乐

见 `docs/dependencies.md` 的 Howler 小节。关键点：必须在用户手势（点击「重播」或任意按钮）之后再 `play()`，否则会被浏览器自动播放策略拦截。

## 6. 边界与不做的部分

- 不做 SSR / 路由 / i18n：单页贺卡没有这些需求，SSR 还会让 Canvas 与 `matchMedia` 多一层兼容成本。
- 不用 CSS Modules / Tailwind：现有 4 个 CSS 文件与 `body` 状态类强耦合，改造成本高、收益低。
- 不引入动画库：描线、弹入、漂浮已由 CSS 完成，GSAP 只在"需要复杂时间轴编排或滚动驱动"时才值得引入。
