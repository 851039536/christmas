# 架构说明

## 1. 总体目标

这张贺卡从「一次性圣诞动画」改成了「可长期运行的四季年历」：

- 日期决定季节、主景变体、照片布局、抽图与动画参数；
- 同一天内容固定，次日自动变化；
- 单页同时展示标题、主景、1–3 张照片与祝词，不做分幕切换，也没有自动推进；
- 主景从一棵圣诞树扩展成春 / 夏 / 秋 / 冬四套手绘线稿；
- 冬季（12–2 月）改为 8 幕圣诞故事：`WinterStoryPage` 自动 / 手动翻幕并显示幕进度，照片直接嵌进主景的照片槽位；第 8 幕后进入全屏终章 `FinaleTree`（铺满视口的米白纸面淡彩松枝树，整本相册轮转选取的回忆只以 9 枚 / 5 枚小相框上树，其余从角上浏览）；春 / 夏 / 秋保持单页与浮动相框；每季 8 个主景模板（共 32 幅），春 / 夏 / 秋桌面宽屏另有翼角线稿（带摆动 / 漂浮 / 闪烁），冬季桌面宽屏为三栏画页并叠加角饰灯串、垂挂彩球与金尘；
- 新增 `#/timeline` 时光轴（全部照片按年月铺开、季节筛选、滚动显现与灯箱）、`#/year[/YYYY]` 年度概览（十二月热度卡、季节分布条与年度统计）与 `#/scenes[/season]` 四季图鉴（季节标签切换、场景卡片换构体重播）；
- 新增 `#/wish` 祝福卡制作页（季节 / 主景 / 配图 / 文案实时预览、随机搭配、复制分享与本地草稿）与 `#/about` 关于与玩法页；
- 照片通过开发模式的上传页写入 `public/photos/`，构建时自动生成清单，静态部署后只读。

核心原则是**组合式每日变化**：不手写 365 套场景，而是用日期种子在「主景变体 × 布局模板 × 抽图 × 动画预设 × 粒子种子」之间做确定性组合。

## 2. 三层分工

```
┌──────────────────────────────────────────────────────────┐
│ React：结构与一次性计算                                   │
│ App / CardPage / UploadPage / SeasonScene / Photos …      │
│ 日期 → DayPlan → 单页布局，计算后写入 style                │
└───────────────┬──────────────────────────┬───────────────┘
                │ body class / CSS 变量     │ style 里的 --enter-delay / --frame-rot / --frame-bob
┌───────────────▼───────────────┐ ┌────────▼──────────────┐
│ CSS：所有时间线动画            │ │ Canvas：季节粒子       │
│ body.live / scene-on          │ │ 一个 rAF 循环，状态在  │
│ @keyframes draw/pop/sunIn…    │ │ effect 闭包里，不进    │
└───────────────────────────────┘ │ React state            │
                                  └───────────────────────┘
```

React 只负责「今天长什么样」，CSS 负责「怎么长出来」，Canvas 负责背景氛围。三者不互相驱动每帧状态。

### 为什么保留 body class

单页的入场、描线、弹入、漂浮都写在 CSS 里，选择器是 `body.scene-on .draw` 这种形式。把状态类继续挂在 `body` 上，可以原样复用整套动画，也不会因为 React 重渲染打断 CSS 动画。

`useBodyLive` 复刻了旧版 `setFlag()` 的关键技巧：

```ts
body.classList.remove(cls);
void body.offsetWidth; // 强制回流，让同一个类再次添加时动画重新播放
body.classList.add(cls);
```

挂载后 `live` 与 `scene-on` 一起生效，因此标题、主景、照片、祝词按各自 `--enter-delay` 依次入场，不需要任何分幕状态。重播时通过 `runId` 让这两个类重来一次；`Photos` 的容器 key 也带上 `runId`，重新挂载以重放入场动画。

### 为什么 Canvas 不放进 React state

背景每帧要更新几十个粒子。如果粒子放 state，60fps 就是每秒 60 次整棵树的重渲染。`useBackgroundCanvas` 在 `useEffect` 里建立闭包状态（粒子数组、DPR、时间基准），动画循环只操作 Canvas。卸载时 `cancelAnimationFrame` + `running = false`，StrictMode 双挂载下也只有一个循环。

### 换页为什么只挂一个真实页面

整页交接不再让旧页与新页同时存在。`usePageTransition` 维护唯一的 `ViewState`、当前交接与最新路由：先由目标纸色的动效层盖满视口，再把页面换成目的地，等新页在遮罩下完成挂载并绘制一帧后，才让动效层退场露出新页。背景 Canvas、相框量测与布局因此始终只有一份，不会出现两层 `position: fixed` 页面互相串位或两个动画循环抢帧。

`config.ts` 的 `PAGE_MOTION` 是时长与形态列表的唯一来源：四种形态（`veil` 纸幕、`shutters` 合页、`sweep` 斜裁、`iris` 纸灯）各自由目标纸色绘制，每次整页交接在除上次之外的形态中随机选一个。`lib/pageTransition.ts` 的 `pickPageMotion` / `reduceMotion` 是纯函数；`reduceMotion` 用自增 token 区分“覆盖结束、绘制屏障结束、揭开结束”，过期事件原样丢弃。`usePageTransition` 以过渡层自身时钟动画的 `animationend` 推进，定时器只在事件丢失时兜底。

- 新页直接在最终透明度下被揭开，不再与遮罩各自播放一套淡入 / 淡出。
- 盖合途中再次导航会取消并从当前可见页重新开始；已在揭开时取消并收掉遮罩，从已提交页面发起下一次交接。只有稳定且仍是最新目的地的页面会播报并接收焦点。
- 减少动效时不创建动效层、不抽取形态；交接途中开启也会立即收掉遮罩并落到最新目标。
- `body.live` / `body.scene-on` 仍由 `useBodyLive` 重置且不做卸载清理，供到达的新页沿用或重播时重新触发。

### 页内照片轮换

当天首轮的抽图来自 `buildDayPlan`，之后每隔 `PHOTO_SWAP.intervalSec` 再加 0–2s 的日期抖动（见 `CardPage`）由 `wavePhotos(plan, pool, wave)` 另开一路随机流重新抽图。**张数始终不变**，所以 `layoutPhotos` 算好的位置、尺寸、外框继续有效，只有图片本身在换。

`PhotoFrame` 维护 `{ current, outgoing }`：`src` 变化时在渲染期把旧图挪到 `outgoing`，两张 `img` 叠在同一个框里分别播 `photoOut` / `photoIn`，`PHOTO_SWAP.fadeMs`（700ms）后卸掉旧图。因此 `Photos` 用 index 作 key，不能用 `src`——否则整张相框会重挂、`frameIn` 重播变成硬切。`prefers-reduced-motion` 下两张都不播动画，并且不启动轮换定时器。

## 3. 日期与每日计划

```
系统日期 / ?date=YYYY-MM-DD
        │
        ▼
src/lib/calendar.ts  dayInfo()
  year / month / day / weekday / season
  seed = year * 10000 + month * 100 + day
  key  = YYYY-MM-DD
        │
        ▼
src/lib/daily.ts  buildDayPlan(day, photoPool)
  root rng = mulberry32(seed)
    ├─ sceneVariant
    └─ wish
  照片 rng = mulberry32(seed ^ PHOTO_SALT)
    ├─ count（1–3，按图池截断）
    ├─ layout（按张数匹配）
    ├─ photos（sample 不重复抽图）
    └─ anim（入场方向 / 间隔 / 漂浮 / 倾角 / 描线顺序）
        │
        ▼
DayPlan ──► CardPage / usePhotoLayouts / SeasonScene / Photos / Canvas
```

同一日期 + 同一图池 = 完全一致的 `DayPlan`；这是「当天固定」的来源，也是单元测试可以断言的基础。

`useDayInfo(pinnedKey?)` 的来源优先级：

```
#/day/YYYY-MM-DD  → 固定该日（可分享的单日页）
?date=YYYY-MM-DD  → 固定预览日
否则              → 系统日期，每 60 秒 + visibilitychange 检查跨午夜
```

`#/days` 与 `#/days/YYYY-MM` 由 `useHashRoute` 解析成日历路由，`#/timeline`、`#/year[/YYYY]`、`#/scenes[/季节]`、`#/wish`、`#/about` 分别解析成对应路由；`App` 按路由渲染 `CardPage` / `DaysPage` / `TimelinePage` / `YearPage` / `GalleryPage` / `WishPage` / `AboutPage` / `UploadPage`，并通过 `pageKind` 给 `.page` 加上滚动容器类（`page--timeline` / `page--year` / `page--scenes` / `page--wish` / `page--about`）。日期切换时 `CardPage` 用 `key={day.key}` 重挂，动画与入场状态自动重置；图鉴内切换季节、年度概览内切换年份与日历原地翻月保持页面实例，不走随机交接；其余页面切换由 `usePageTransition` 做整页交接。

## 4. 模块职责

| 文件 | 职责 |
| --- | --- |
| `App.tsx` | 路由分发、页面容器主题属性与交接层渲染 |
| `hooks/usePageTransition.ts` | 唯一页面视图、最新路由对账、动画事件/兜底推进、播报与焦点时机 |
| `lib/pageTransition.ts` | 随机形态挑选与带 token 的交接状态机（纯函数） |
| `lib/routeTheme.ts` | 路由 → 纸面主题；首页查询串与图鉴代表月的唯一解析处 |
| `styles/transition.css` | 页面层规则、四种交接动效、到达态与减少动效 |
| `lib/calendar.ts` | 季节判定、`DayInfo`、`?date=` / `#/day/` 解析、月历格子与翻日 |
| `lib/random.ts` | `hashSeed` / `mulberry32` / `int` / `pick` / `shuffle` / `sample` |
| `lib/daily.ts` | 日期 + 图池 → 主景变体、照片、布局、动画、祝词；`wavePhotos` 负责页内轮换 |
| `lib/layout.ts` | 1–3 张照片的布局模板与碰撞规避（纯函数） |
| `lib/photos.ts` | 读取清单、拍摄日期索引、当天照片、有图日期列表 |
| `lib/photoDates.ts` | 按日期分组、「当天优先，无则全池」选池、有图日期翻页 |
| `lib/holidays.ts` | 公历 / 农历节日表与 `holidayOf({ year, month, day })`（公历优先） |
| `lib/lunar.ts` | `solarlunar` 封装：`lunarOf`、`nextDay`、除夕判定，越界与 `-1` 统一返回 `null` |
| `lib/background.ts` | 每日背景配方（纸面 / 密度 / 风向 / 地平线等，纯函数） |
| `lib/pageTheme.ts` | 主题值生成与唯一序列化出口 `surfaceThemeProps`；`setPageTitle` |
| `lib/math.ts` | `clamp` / `rnd` / `roundTo`（原先在三个文件各写一份） |
| `lib/timing.ts` | 绝对时间轴 → 相对主景基准的延迟；每日描线顺序 |
| `lib/styles.ts` | `cssVars`：把自定义属性安全塞进 `style` |
| `lib/svg.ts` | `applyDrawLengths`：写入 `--draw-len` 供描线动画使用 |
| `hooks/useHashRoute.ts` | `#/days`、`#/day/…`、`#/timeline`、`#/scenes/季节`、`#/upload` 路由解析；`routeId` 判断是否换了页面 |
| `hooks/useDayInfo.ts` | 当前日期、跨午夜刷新、固定单日、季节与背景配方落地 |
| `hooks/useBodyLive.ts` | 挂载 / 重播时重置 `body.live` 与 `body.scene-on` |
| `hooks/usePhotoLayouts.ts` | 量主景/页眉/页脚/祝词，为单页算一份照片布局（位置与风格两条随机流） |
| `hooks/useReducedMotion.ts` | 跟随系统「减少动态效果」设置 |
| `hooks/useMediaQuery.ts` | 通用媒体查询状态，终章按视口宽度取 30 / 15 张相册回忆供轮看 |
| `hooks/useBackgroundCanvas.ts` | 季节粒子、星空、地平线、星环、DPR、背景配方落地 |
| `components/CardPage.tsx` | 单页组装，可固定某一天；冬季分流到 `WinterStoryPage`，其余季节保留页内照片轮换 |
| `components/WinterStoryPage.tsx` | 冬季 8 幕故事：自动推进、进度条、上一幕 / 下一幕、圆点、桌面三栏、键盘、滑动、重播、终章切换与焦点归还 |
| `components/FinaleTree.tsx` | 终章：满屏树景上的无可见文字界面、九枚 / 五枚放大的回忆吊坠、四角纯图标按钮、单张大图查看层、键盘与焦点归还 |
| `components/FinaleCanvas.tsx` | 终章画布生命周期：离屏静态树只建一次，动画循环、暂停、减少动效、精细指针视差与无 Canvas 兜底 |
| `components/FestiveEdges.tsx` | 冬季故事页桌面角饰（≥1024px）：松枝、暖灯、彩球、金尘、雪堆，另有两侧垂藤（1200–1699px）与底部松枝灯串（≥1200px），纯装饰且不接收指针事件 |
| `components/WingDecor.tsx` | 四季桌面两翼线稿：外层定位、内层承载 CSS 动效 |
| `lib/treeFinale.ts` | 终章选图纯逻辑：整本相册去重、按日期组轮转、当天优先与稳定洗牌 |
| `lib/finaleScene.ts` | 终章场景计划：视口适配与竖屏居中、顶星、放大的吊坠安全落位 / 抽样、动态挂饰的挂点 / 幅度 / 周期与种子确定性 |
| `lib/finaleRenderer.ts` | 终章 Canvas 2D 画笔：米白纸面上的灰绿淡彩松枝与细针叶、雪坡、前景枝影、静态离屏层，以及摆荡的星 / 彩球 / 铃 / 水滴 / 雪花挂饰和暖灯 / 顶星 / 线描雪片 / 星屑 / 光斑动态 |
| `lib/wingDecor.ts` | 四季两翼装饰位、形态路径与种子动效 / 错峰延迟 |
| `lib/festiveDecor.ts` | 冬季桌面边缘纯几何：两侧垂藤松枝与底部松枝灯串（松针、暖灯、挂饰与垂线） |
| `hooks/usePointerParallax.ts` | 桌面细指针视差：归一化指针位置写入根元素 `--parallax-x / -y`，触屏与减少动效不启用 |
| `components/TimelinePage.tsx` | `#/timeline` 时光轴：季节筛选、滚动显现与灯箱状态管理 |
| `components/PhotoLightbox.tsx` | 灯箱：键盘 / 滑动翻页、焦点循环、滚动锁定与关闭后焦点还原 |
| `components/YearPage.tsx` | `#/year[/YYYY]` 年度概览：统计卡、季节分布条、十二月热度卡与年份导航 |
| `components/ScrollProgress.tsx` | 可滚动页面顶部滚动进度条：写 `--progress` 与 `top` 抵消滚动 |
| `components/WishPage.tsx` | `#/wish` 祝福卡制作：实时预览、季节 / 主景 / 配图 / 文案、随机搭配、复制与本地草稿 |
| `components/AboutPage.tsx` | `#/about` 关于与玩法：四季卡、玩法指南、快捷键、照片与无障碍说明、页面地图 |
| `components/GalleryPage.tsx` | `#/scenes[/季节]` 四季图鉴：季节切换、卡片换构体重播、冬季照片槽位预览 |
| `components/ScenePhoto.tsx` | 场景照片槽位：SVG `<image>` + `clipPath`、交叉淡入、缺图回落 |
| `components/SceneShapeView.tsx` | 场景图元（含 `rect`）统一渲染，供装饰与槽位回落 / 框饰共用 |
| `components/EmptyDay.tsx` | 固定单日无实拍时的空状态，卡片单页与故事页共用 |
| `lib/winterStory.ts` | 8 幕序列、旁白、节日开场 / 收尾与 `allocateStoryPhotos` |
| `lib/scenePhotoSlots.ts` | 冬季 8 个模板的静态照片槽位表（几何、形状、框饰、时刻、摆动） |
| `lib/timeline.ts` | 时光轴按月分组、季节筛选、摊平与计数（纯函数） |
| `lib/year.ts` | 年度统计：十二个月照片数 / 节日 / 最活跃月份与季节分布（纯函数） |
| `lib/wishCard.ts` | 祝福卡：默认 / 轮换文案、字数上限、场景种子、配图倾角、复制文本与随机搭配（纯函数） |
| `components/DaysPage.tsx` | `#/days` 月历页 |
| `components/SeasonScene.tsx` | 按季节调度四套主景，并调用 `applyDrawLengths` |
| `components/scenes/*` | 春 / 夏 / 秋 / 冬线稿与每日变体 |
| `components/Photos.tsx` / `PhotoFrame.tsx` | 单页照片层；相框形状 / 描边 / 胶带 / 色调 / 入场与换图淡入 |
| `components/*` 其余 | `BackgroundCanvas` / `Masthead` / `Wish` / `Footer` / `DrawPath` / `ReplayButton` |
| `components/UploadPage.tsx` | `#/upload` 照片管理，按拍摄日期分组 |
| `vite-plugin-photos.ts` | 扫描清单 + EXIF 解析 + 开发模式上传 / 改日期 / 删除接口 |

## 5. 照片管线

```
public/photos/*.jpg|png|webp|avif|gif
        │
        ├─ 开发服务器启动 / 文件增删 / vite build 前
        ▼
vite-plugin-photos.ts
        │
        ├─ exifr 读取 DateTimeOriginal / CreateDate / ModifyDate
        ├─ 兜底：文件名日期 → 文件 mtime → null
        ├─ 生成 src/generated/photos.json { files, items }
        ├─ 手动日期覆盖存于 public/photos/.photo-days.json
        └─ 开发模式挂载 /api/photos
              POST   { name, data(base64), takenAt? } → 清洗文件名 → 写盘 → 即时解析 EXIF
              PATCH  { name, takenAt | null }         → 写入 / 清除手动日期 → 重写清单
              DELETE ?name=... | { names: [...] } → 校验清单内文件 → 单张 / 批量删除（并清理手动日期）
        │
        ▼
src/lib/photos.ts  STATIC_PHOTOS / PHOTO_META / PHOTO_BY_DAY
        │
        ▼
pickPhotoPool(dayKey) → 当天实拍优先，否则回退全池
        │
        ▼
buildDayPlan(day, pool) → 当天 sample 1–3 张
```

`files` 保持 `string[]`（旧消费方与测试依赖），`items` 是附加元数据：

```jsonc
{ "src": "photos/a.jpg", "takenAt": "2026-12-24", "source": "exif" }
```

设计取舍：

- **不用后端**：开发模式用 Vite 中间件直接写项目目录；静态部署后上传页只读。
- **不引 multipart 依赖**：上传用 JSON + base64，限制单文件 15MB、请求 25MB。
- **EXIF 在 Node 侧读**：构建期能覆盖「直接把照片拖进 `public/photos`」；dev 上传落盘后再解析一次，清单立即生效。`exifr` 只在构建/开发期使用，不进浏览器产物。
- **时区安全**：EXIF 是本地墙钟时间，只取 `YYYY-MM-DD` 字符串分组，不转 UTC。
- **清单放 `src/`**：静态 import，无需运行时 fetch；文件随仓库提交一份（构建时会被插件覆盖），因此 fresh clone 不装依赖也能通过 `tsc --noEmit`。注意 `npm run build` 是 `tsc --noEmit && vite build`，插件在 `buildStart` 阶段才重写清单，仓库里的那一份就是这一步的输入。
- **图片按文件名排序**：落盘名只追加 `-1/-2` 序号，不加时间戳前缀（否则会覆盖文件名里的日期）；删除会改变图池，从而改变同一天的抽图结果。
- **缓存**：按 `src + mtime + size` 缓存解析结果，dev 热更新只处理新增/变化的图片。

安全措施：`path.basename`、ASCII slug、长度限制、扩展名白名单、文件头校验、只允许删除清单内文件。

## 6. 布局引擎

`layoutPhotos` 输入：张数、模板、视口、页眉/页脚/祝词边界、主景包围盒、动画预设、随机流。

- 尺寸按张数与桌面/移动端分档；移动端用 `compact` 再缩小，并用 `preferTop` 放到页眉下方。
- `CardPage` 把页脚与祝词里更靠上的那条边作为 `footTop`，照片不会压到祝词。
- 左右侧空间足够时优先分置两侧；不够时退回同侧叠放或底部横排。
- `findSpot` 先试偏好位置，再在附近抖动 140 次，最后按网格扫描；极端窄屏用 `findLoose` 兜底。
- 每放一张都检查视口、页眉页脚、主景包围盒与已放置照片（14px 间距）。

相框最终样式：

```tsx
style={{
  width: size, left: x, top: y,
  '--frame-rot': `${rot}deg`,   // 静态倾角
  '--fx': `${fx}px`,      // 入场位移（仅 drift 入场用到）
  '--fy': `${fy}px`,
  '--bob': `${bob}s`,     // 漂浮负延迟，错开相位
  '--enter-delay': `${delay}s` // 依次入场，叠加 TIMELINE.photos
}}
// 其余表现靠 data 属性选择器，CSS 只写每种原语一次
data-shape / data-finish / data-tape / data-filter
data-reveal / data-caption / data-shadow
```

`--fdur / --famp` 写在 `.frames` 容器上，由当日 `AnimPreset` 决定漂浮周期与振幅。

### 相框风格是组合出来的，不是画出来的

`decorate()` 用同一个随机流抽出七个正交维度，`PhotoFrame` 把它们写成 `data-*`，`frames.css` 为每个取值写一条规则：

| 维度 | 取值 | CSS 里做了什么 |
| --- | --- | --- |
| `shape` | circle / rounded / polaroid / arch / oval / stamp / film | 只改圆角、内边距、`img` 的 inset 与伪元素 |
| `finish` | plain / gilt / double / dashed | 只改 `border` 与 `outline` |
| `tape` | none / top / corner | `.frame__bob` 的 `::before` / `::after` 两条胶带 |
| `filter` | none / warm / cool / mono / fade | `img` 的 `filter` |
| `reveal` | drift / zoom / spin / flip / drop | 换一条 `animation-name` |
| `caption` | index / none / wide | `figcaption` 的字距与显隐 |
| `shadow` | soft / lift / deep | `box-shadow` |

组合数是 7×4×3×5×5×3×3，但 CSS 只需十几条规则；换风格时加一个取值 + 一条规则，日期种子自动开始使用它，不需要为某一天单独写样式。

两个由形状决定的约束写在 `decorate()` 里：`film` 自带深色边框且不贴胶带，`stamp` 走「素边 / 虚线」而不是金边双线，`oval` 不贴胶带（椭圆顶部收在方框内，胶带会悬空）。`oval` 用 `aspect-ratio: 4/3 + margin: 12.5% 0` 把高度收在正方形占位框内，因此不影响碰撞检测。

只有 `drift` 入场需要方向向量（`--fx/--fy`），其余四种由关键帧自己完成，此时 `fx/fy` 恒为 0。

## 7. 四季主景与每日变体

四套场景统一 `viewBox="0 0 300 470"`，复用 `DrawPath` / `applyDrawLengths` 的描线机制：

- 春：花枝、樱花簇、嫩芽、草地；变体控制左右镜像与花簇数量。
- 夏：太阳、海平线、海浪、帆船、海鸥、云；变体控制太阳位置、船的位置与云量。
- 秋：枫树冠、枝干、枫叶、果篮或南瓜；变体控制镜像与额外落叶。
- 冬：圣诞树、彩球、铃铛、礼物、顶星；变体控制彩球数量、礼物数量与描线顺序。

每套场景都放一个透明的 `.ground-ref` 线，`useBackgroundCanvas` 通过它的 `getBoundingClientRect()` 取得地平线，不再写死比例。顶星光环围绕主景里带 `.star` 类的顶星绘制（目前只有冬季圣诞树模板有），中心与半径都取顶星的实际位置；没有顶星的场景不画光环。

每日变化还包含：

- 标题逐字步长（0.02–0.06s）；
- 描线顺序（正序 / 倒序 / 从中间向外）；
- 照片入场方向（左 / 右 / 上 / 下 / 缩放）；
- 入场间隔（0.12–0.28s）、漂浮周期（7–11s）、振幅（3–7px）、倾角上限（2–7°）；
- 背景配方：纸面明暗、冷暖偏移、渐变中心、暗角、密度、速度、风向、地平线振幅、闪烁速率、冬季光环半径；
- 每日点缀层形态（极光 / 流星 / 光斑 / 风带 / 无）与主景持续动画的节奏倍率。

### 每日背景配方

`src/lib/background.ts` 的 `backgroundRecipe(seed, season)` 用 `mulberry32(hashSeed(seed ^ seasonSalt ^ 0x9e3779b))` 一次抽取全部字段并 clamp，保证同日同季稳定、次日变化。配方分成两条落地路径：

- **纸面**：`useDayInfo` 把 `light / warm / vignette / skyY` 写成 `--day-*` CSS 变量，`season.css` 的 `body[data-season]` 用多层渐变读取，无需额外 DOM 层。
- **Canvas**：`useBackgroundCanvas` 用 `density` 调整星星/微尘/季节粒子数量，`speed` 与 `wind` 调整速度与横向漂移，`horizon` 调整地平线起伏，`twinkle` 调整闪烁频率，`haloShift` 微调冬季光环半径；光环中心取自主景里 `.star` 顶星的实际位置。`reduce` 模式固定最安静的参数。
- **主景节奏**：`ambient` 写成 `--day-ambient`，`tree.css` 的持续微动画用它缩放时长，因此每天的摆动/漂移快慢不同。
- **每日点缀层**：`pickAccent(seed, season)` 从 `SEASONS[*].accents` 里挑一种形态（含 `none` 安静日），`useBackgroundCanvas` 用独立随机流（`ACCENT_SALT`）生成图元，叠在季节粒子上；`reduce` 时整体关闭。

`buildDeco()` 每次重建都会重置随机流（`rng = mulberry32(...)`），因此窗口缩放后同一天的粒子排列不会继续「往下抽」。

冬季落雪由 `createSnowParticles()` 生成三层景深：远层（`layer 0`，`theme.dust` 小圆点）、中层（`layer 1`，六出主臂 + 单对分叉）、近层（`layer 2`，六出主臂 + 两对分叉 + 中心点，半径更大、速度更快、透明度略低）。每层数量为 `clamp(round(W / span), min, max) × density`，横向速度受 `wind × 景深风系数` 偏移，色号在 `particle`（旧金茶 `#b39a72`）与 `particleAlt`（松绿灰 `#98aa99`）之间交替，与终章纸面雪片同源；冬季 `dust` 与 `accent` 同步收进暖茶灰与雾松绿色系。横向摆动、微尘、萤火与光斑都按 `dt` 累加位移（`petal` / `leaf` 沿用等价原 60Hz 表现的 `sway 8.4 px/s`），高刷新率屏幕不再加速。近层雪花在晶面相位峰值偶尔闪一枚四角雪光（`drawSparkle`，取 `theme.star`）。冬季点缀候选为 `flurry / aurora / meteors / bokeh / none`：`flurry` 由 `createFlurryFlakes()` 生成一阵同向斜扫的快雪（约四成半小六出线描、其余远层圆点），在 `flurryPeriod(W)` 秒的循环里按 `FLURRY_LEAD + delay` 起阵、按 `life` 横掠视口，入场 / 离场用 0.25s / 0.35s 平滑包络，位置由封闭公式按 `elapsed` 求值，重播或缩放后自然重新起阵。

## 8. 冬季圣诞故事（多幕 + 场景照片槽位）

冬季的 `#/` 与 `#/day/…` 在 `CardPage` 里按 `day.season === 'winter'` 分流到 `WinterStoryPage`；春 / 夏 / 秋继续使用 `CardView`。

### 故事计划

`lib/winterStory.ts` 的 `buildWinterStory(day, pool, wave)` 是纯函数：

- 幕序列固定 8 幕：`winter-tree`（点亮）→ `winter-snowman`（相伴）→ `winter-wreath`（团圆）→ `winter-cottage`（归处）→ `winter-hearth`（炉火）→ `winter-sleigh`（赠礼）→ `winter-village`（灯火）→ `winter-lantern`（守夜）；每天八个冬季模板全部出场，每幕场景参数种子由 `day.seed` 与独立盐值 + 幕序号派生，场景变体与旁白按日期变化。
- 旁白每幕 2–3 条候选按种子挑；平安夜 / 圣诞日由 `HOLIDAY_LINES` 覆盖开场与收尾，祝词沿用 `holidayOf(day)?.wish ?? pick(winter.wish)`（与 `buildDayPlan` 同一条随机流）。
- `allocateStoryPhotos(pool, slotCounts, rng, wave)` 做跨幕轮转：图池洗牌成队列依次取用，第一轮每幕至少 1 张，之后逐轮补满其余槽位；同一幕不重复；本幕已用遍图池不同照片时余下槽位留 `null` 走回落；队列耗尽重洗。`wave` 让新一轮从不同照片开始（首轮队列按 `wave % pool.length` 轮转）。六个模板槽位合计 11 个（树 3 + 雪人 1 + 花环 1 + 小屋 3 + 雪橇 2 + 提灯 1）。
- `wave` 在终章点「再看一遍」时 +1，或在故事页右下角「重播」时归零；不再由末幕自动循环累加，`plan` 重新计算并由 `ScenePhoto` 淡入新照片。

### 场景照片槽位

`SceneSpec.photos?: ScenePhotoSlot[]` 是可选扩展（仅冬季模板生成），槽位几何以中心 `cx/cy` + `width/height` 表示，`fallback` / `frame` 图元用以槽位中心为原点的局部坐标：

- `lib/scenePhotoSlots.ts` 的 `WINTER_PHOTO_SLOTS` 是静态表：树 3 个挂饰、雪人肚子 1 个、小屋两窗 + 阁楼圆窗 3 个、花环中心 1 个、雪橇礼盒 2 个、提灯玻璃 1 个；`winterPhotoSlotCount(id)` 让故事分配直接读同一份长度。
- 冬季模板 `withFallbacks(id, fallbackOf)` 把静态锚点转成 `SceneSpec.photos`，并补上每日变化的回落图元（彩球、按钮、亮窗 / 素窗、中心星、礼盒与小蝴蝶结、烛火与光晕），原有对应装饰从 `decor` 中移除以免重复。
- 渲染层序（`SceneRenderer`）：底色 fills（镜像组内）→ `g-photos` → 描线 `.g-lines` 与 `decor`（镜像组内）→ `.ground-ref`。照片组放在镜像组之外，由 `ScenePhoto` 自己按 `flip` 把 `cx` 换算成 `300 - cx`、旋转取反，图片本身不镜像；这样窗棂、花环内圈、提灯框线与挂绳会压在照片之上。
- `ScenePhoto` 用 `useId()` 派生唯一 `clipPath` id（同一页可能同时挂多张场景与照片），支持 `circle / rounded / arch / rect / oval` 裁形；`<image preserveAspectRatio="xMidYMid slice">` 负责居中裁切。换图沿用 `PhotoFrame` 的 `{ current, outgoing }` 两层交叉淡入（`PHOTO_SWAP.fadeMs`），加载中 / 失败 / `src` 为空时显示槽位回落图元，框饰只在照片可见时叠加。
- 入场与摆动复用 `.scene-decor--pop` + `.scene-decor__sway` / `.sway--bell` 体系，因此 `body.scene-on`、`.page.is-arrival` 与 `prefers-reduced-motion` 的既有规则自动生效；新增样式在 `styles/tree.css` 的 `.scene-photo*` 与 `styles/story.css`。

### 故事页交互

- 自动推进：`STORY.actMs`（默认 3 秒，8 幕约 24 秒）由 `setTimeout` 驱动；换幕、重播、手动翻页都会通过 effect 清理并重排计时。终章打开、从终章返回（`autoPaused`）或标签页隐藏时清除计时并暂停进度条；手动翻幕恢复自动播放。`visibilitychange` 把 `pageHidden / timerTick` 写入状态：隐藏时清除计时并暂停进度条，回到前台后 `timerTick + 1` 重排计时，进度条与左栏图标倒计时环的 `key` 含 `timerTick` 随之从头开始。圆点下方的 `.story__progress-fill` 用 `storyProgress` 在 `--story-dur` 内从 0 走到 1，左栏 `.story__act-ring-fill` 用 `actRing` 同长同步，手动翻幕 / 重播时随幕 `key` 重置；为在 3 秒内完成入场，`story.css` 用 `animation-delay: calc(var(--enter-delay) * .34)` 压缩了 `.story__view` 内描线、装饰弹出与照片槽位的延迟。减少动效时隐藏进度条与光环 / 星屑。
- 手动切换：上一幕（首幕禁用）/ 下一幕（末幕为「点亮圣诞树」星形图标，点击进入终章）、圆点（`aria-current="step"`）、窗口级键盘 ←/→（仅 `active` 且 `finaleOpen === false` 时监听）、触摸 / 触控笔横向滑动（`STORY.swipePx`，鼠标拖动不触发）。幕标题通过 `.sr-only` 的 `aria-live` region 播报；进入终章后由 `FinaleTree` 自己处理键盘与播报。
- 重播：故事页「重播」使 `runId + 1`、`actIndex = 0`、`wave = 0` 并调用 `useBackgroundCanvas` 的 `reset()`；终章「再看一遍」同样重置 `runId` 与背景，但 `wave + 1` 换一批照片并回到第 1 幕，两处都会关闭终章、解除 `autoPaused` 并恢复自动播放。`.story__view` 的 `key` 含 `runId / wave / act.id`，重挂后重新播放描线与装饰入场。`useBodyLive(runId)` 负责重置 `body.live / scene-on`。
- 背景：Canvas 只建一次、飘雪跨幕持续；`sceneRef` 指向当前幕 SVG，每幕挂载后 effect、1.3s 后（等顶星 pop 入场）与字体就绪 / resize 时调用 `measure()`：地平线对齐当前幕的 `ground-ref`，顶星光环对准 `.star` 的实际位置，没有顶星的幕为 `null`。星环半径在 `frame()` 里叠加 `sin(elapsed * 1.4)` 的 4% 呼吸（`prefersReduced` 时固定）；`haloShift` 仍用于日期间的半径微调。
- 持续动效：`SwayKind` 新增 `float`，树礼物、雪橇礼盒与雪橇照片槽位在 `pop` 入场后以 `gentleFloat` 上下轻浮；无照片时槽位回落里的 `.photo-glow`（窗口 / 提灯火光）用 `glowPulse` 呼吸；两者都随 `--day-ambient` 调整节奏，并在 `prefers-reduced-motion` 下关闭。
- 构图取景：`SceneRenderer` 把全部可见图元包进 `<g class="scene__art">`，`.ground-ref` 留在外层不参与变换；`SeasonScene` 在 `.scene-wrap` 上输出 `data-scene`，`styles/story.css` 为八个冬季模板各写一组 `--art-x / --art-y / --art-s`，把 `.scene__art` 统一映射到「地面基线固定在 viewBox y=428、主体宽度 272、顶部不超过 y=8」的取景框：八个模板共享同一条地面线和同宽主体，高场景向上生长、矮场景贴地，翻幕时地平线与地面不跳动。系数由各模板主体包围盒推算，改动场景构图或槽位后需同步。
- 文案与控件细节：幕标题两侧渐隐金线并做字距视觉居中（文本节点用负 `margin-right` 抵消末尾字距），旁白与收尾祝词错峰淡入（`storyCopyIn`），主景描线仍按 `DrawPath` 时间轴进行；上一幕 / 下一幕使用 SVG 图标，末幕下一幕按钮换成星芒图标并标注「点亮圣诞树，进入终章」，焦点态带金色描边与外圈阴影。
- 翻幕方向：`stepDir`（`next / prev / none`）写在 `.story__view` 的 `data-dir` 上，对应 `storyActNext / storyActPrev` 两个左右轻移关键帧；自动推进、手动按钮、圆点（按目标与当前序号比较）、键盘与滑动都会先设置方向，重播时归零回到默认 `storyActIn`。
- 到达态：`styles/transition.css` 的到达态“直接终态”规则限定在 `.stage:not(.stage--story)`，因此从日历 / 其它页面经交接层进入冬季故事后，每一幕（含手动切换后的新幕）仍会完整播放描线、装饰 pop 与文案淡入；页眉、祝词与重播按钮仍沿用到达态的轻量处理。
- 页脚文案：故事模式下 `Footer` 接收 `story`，主页没有当天实拍时把「今天从相册里为你挑了 N 张」换成「这个故事从相册里为你挑了 N 张」（`N` 为该轮故事出现的不同照片数）；固定单日的文案不变。
- 减少动效：不启动自动推进计时器；`story.css` 取消幕入场动画、文案淡入与按钮过渡，主景终态仍由 `tree.css` 的 reduce 规则负责；终章打开后仍可手动进入，`finale.css` / `festive.css` / `wings.css` 关闭所有持续动效并隐藏雪粒。
- 固定单日无实拍时仍走 `EmptyDay` 空态；主页图池为空时故事照常播放，所有槽位回落为手绘装饰。

### 终章：铺满视口的纸上松枝树

- 触发：第 8 幕自动计时到点或点击末幕「点亮圣诞树」后 `finaleOpen = true`。此时 `WinterStoryPage` 直接返回 `<FinaleTree … />`，不再渲染页眉 / 页脚 / 背景画布 / 重播按钮；终章 `position: fixed` 铺满当前 `.page`，停留不自动关闭。空日（`isEmptyDay`）仍直接走 `EmptyDay`，无法进入终章。
- 返回与重播：`Esc` / 左方向键 / 右上返回图标关闭终章并回到第 8 幕，同时置 `autoPaused = true` 暂停自动播放，避免 3 秒后又弹回；手动翻幕、点击其他幕或右下回环图标会恢复自动播放。进入终章后焦点交给 `.sr-only` 标题；关闭后由 effect 把焦点还给重新挂载的末幕按钮。回环图标重置到第 1 幕并 `wave + 1`。
- 选图：`lib/treeFinale.ts` 的 `selectTreePhotos(all, byDay, dayKey, seed, limit)` 从 `STATIC_PHOTOS` 全量去重后按 `PHOTO_BY_DAY` 分组；日期组从第一个 `>= day.key` 的组开始轮转，组内按日期种子洗牌，未识别日期的照片作为最后一组补齐。`TREE_FINALE.maxPhotos = 30`、`compactPhotos = 15` 由 `useMediaQuery` 按 `WIDE_BP` 选择，只决定可供查看的照片池；真正上树的是 `TREE_FINALE.ornaments = 9`、`compactOrnaments = 5`。`planFinaleScene` 的 `pickOrnamentPhotoIndexes` 把相册池均匀分桶后按种子抽索引，保证不重复、不扎堆，照片不足时全部使用。0 张时树体仍完整，不在画中央放空状态卡，只在右下角保留一个指向上传页的相册图标。`PHOTO_META.takenAt` 只用于生成照片按钮的 `aria-label` 与大图 `alt` / `.sr-only` 图注，界面上不再显示悬停日期。
- 场景计划：`lib/finaleScene.ts` 的 `planFinaleScene(seed, width, height, photoCount)` 是纯函数，画布与 DOM 共用同一份 1000 × 1120 设计坐标。`isCompactFinale` 以宽度 < 760 或高度 < 560 切紧凑版；`fitFinaleFrame` 在桌面按高度定大小（树高约 1.09 倍视口、顶星距上缘约 6% 视口高、主干越过下缘约 10.5%），紧凑竖屏按宽度定大小（宽度上限 1.06 倍视口，最宽枝条各出血约 3%）并把整棵树居中放在上下操作区之间。顶星与灯串坐标来自同一场景种子：13 层松枝上生成 50–75 盏旧金暖灯（紧凑版更少），每盏带相位、速度与闪烁幅度。`photoAnchors` 输出视口像素中心点、按轮廓变化的宽高、倾角、错峰入场时间与形状；桌面 9 枚、紧凑版 5 枚，相框基准尺寸为桌面 56–80px、紧凑版 46–62px（约为旧尺寸的 1.25 倍），形状由种子从圆、圆角方、拱、椭圆、邮票五套轮廓里混合抽取（桌面九枚五种都出现，紧凑版各一枚）；桌面最下方锚点抬到 y=925，保证放大后在 1024×600 / 1440×900 等矮窗仍完整留在视口内。终章不再有祝愿纸签。`hangingOrnaments` 给出 24 枚（紧凑版 12 枚）动态挂饰的挂点、细线长、尺寸、颜色、纹样、摆幅（约 10–19°）、角速度与初相：五种形态为折面五角星、哑光彩球（素面 / 缎带 / 点雪三纹）、带蝴蝶结与独立铃舌的小铃铛、切面水滴、线描雪花；每个尺寸和摆幅都留有大小节奏，相位与周期不整齐划一。测试覆盖 1024×600 到 3440×1440 与 320×480 到 844×390，保证照片留在视口、落在树冠内、不压顶星且彼此不相交；另检查放大后的相框尺寸、挂饰数量 / 五种形态 / 四色调 / 幅度层次与种子稳定。
- 绘制分层：`FinaleCanvas` 在 `planKey`（种子、视口尺寸、紧凑标记）变化时调用 `createFinalePainter(canvas, plan)`；后者先 `buildStaticLayer`，画一层极淡的米白纸晕、一层先画树干后画后 / 主 / 前三级共 13 层的浅灰绿松枝与扇形细针叶（颜色取灰绿、淡松绿与少量旧金高光，按颜色和线宽合批描边，避免数千次单独 stroke）、薄雪坡和两翼极淡的纸面前景枝影。静态层铺进离屏画布后，每帧只复制静态层并叠加动态：桌面约 96 片茶色细雪 + 24 片较快的近雪（紧凑版 32 + 9，按面积比例缩放并设上下限），其中约 72% 的细雪与 66% 的近雪用 `pickAmbientPoint` 初始落在树两侧和四角的留白里，并带更小的 `windFactor`（细雪约 0.2–0.36、近雪约 0.3–0.5），只随微风和自身摆动轻移，不会很快被整场风横向带到树心；其余雪片均匀铺在整屏，所有雪片以封闭公式从 `time` 计算位置，可暂停、可重复且不会积压。另有 13 个上浮的纸色光斑（5 个）、24 片旋转的线描六角雪片（9 片，约八成留给周边）、26 枚四角星屑（10 枚）、26 点（10 点）金尘、沿枝由下向上亮起的旧金暖灯（高光强度与光晕略增，每隔几盏在呼吸高点闪一枚小十字星）、24 枚（紧凑版 12 枚）动态挂饰、淡金顶星光晕与短星芒。动态挂饰以细挂线的枝上小钉为轴做钟摆旋转：`angle = amplitude · settle · (sin(ωt+φ) + 0.2·sin(2.13ωt + 1.7φ + 0.5))`，其中 `settle = 1 + 1.15e^(−1.12·age)`，所以刚入场时先夸张地摆动约两倍幅度，数秒内自然收回到 10–19° 的日常幅度；彩球、星饰在高光相位闪一枚小星芒，雪花在挂线内单独自转，铃铛的小铃舌再落后约半拍。动态层使用普通叠色而不是夜色里的加色发光，保证亮底上仍分层清楚。`FinaleCanvas` 的 rAF 循环只在未被查看层暂停且未开启减少动效时运行；`timeRef` 累计有效时间，暂停不重置入场进度；`document.hidden` 时浏览器停 rAF，恢复时 dt 封顶 50ms，不补放积压帧。DPR 上限 2，画布物理像素总数预算 1200 万，超出时降低 DPR。仅 `(pointer: fine)` 且非减少动效时监听指针，平滑后给静态树 / 灯与尘雪 / 星片不同系数的小幅视差；紧凑版幅度更小。`getContext('2d')` 失败时组件显示 CSS 静态灰绿树影 `finale__fallback`，真实吊坠按钮与操作仍可用。
- DOM 与样式：`.finale` 直接 `position: fixed; inset: 0; width: 100vw; height: 100dvh`，内部不再有标题 / 舞台 / 底栏的纵向流；底色、纸纹、旧金与松绿变量保持和站内其他纸页一致的米白主题。`.finale__canvas` 在 0 层，浅纸色上下渐隐、低透明纸纹与淡暖暗角在其上。终章**不渲染任何可见文字或数字，也不使用 `title`**：左上题款 / 副标题、祝愿纸签、悬停日期、左下祝福与提示、按钮文案、相册数量、查看层编号 / 日期 / 快捷键说明全部移除；DOM 中只保留 `.sr-only` 的标题 `满树星光`（进入时聚焦）、`aria-live` 播报区与查看层 `figcaption` / 翻看说明，图标按钮以 `aria-label` 命名。四角操作只剩图标：右上返回箭头，右下相册回忆与回环重播（无照片时相册入口变为整理相册图标链接），都是 44×44px 纸质圆钮（米白半透明底、旧金细边、19px 线描图标），由 `data-ready` 以 `opacity / translate` 淡入，悬停加深底色与图标、键盘 `:focus-visible` 保留 2px 金色轮廓。吊坠是 `.finale__lockets` 内真实 `<button>`，位置 / 宽高 / 倾角 / 形状类由场景计划写成 CSS 自定义属性；按钮内只有一根细线、随形状变圆角的纸质小相框与照片，不再有日期胶囊；缺图时相框内改画线描破图图标并由按钮 `aria-label` 说明。相框用米白纸边、细旧金 / 灰绿 / 莓棕线与很浅的纸影，不做金属渐变；照片只轻轻去饱和，悬停 / 聚焦时抬升并恢复。`.shape-circle / square / arch / oval / stamp` 分别控制圆角、拱顶与邮票双线，入场用独立的 `translate / scale` 动画避开按钮自身定位 transform，外侧按钮负责落位，内层相框负责 hover 放大与键盘 `outline`。动态挂饰全部在 Canvas 内、不占 DOM 与焦点；祝愿纸签的数据模型、DOM 与 CSS（`wishTag*` / `finaleTagIn` / `finaleTagSway`）一并删除。减少动效时以 `entryElapsed = 10` 画成略带固定倾角的静止状态，不启动 rAF。
- 单张大图：点击照片打开 `.finale-viewer`（`role="dialog" aria-modal`），焦点移到关闭按钮，Tab 在关闭 / 上一张 / 下一张三个按钮之间循环，←/→ 翻图，`Esc` 或点遮罩关闭并把焦点还给打开它的照片；打开时 `.finale__inner` 设 `inert`，避免焦点跑到底层按钮。终章自己的 `keydown` 监听先处理查看层（Esc 关查看层、←/→ 翻图），没有查看层时 Esc / ← 返回故事。查看层同样不显示标题、编号、日期或快捷键文字：`figcaption` 与翻看说明使用 `.sr-only`，关闭 / 上一张 / 下一张保持 44px 圆形图标按钮，缺图时以破图图标替代说明文字，图片的 `alt` 仍保留给读屏。
- 相册浏览与失败兜底：右下角相册回忆图标（`aria-label="相册回忆，共 N 张照片"`）把 `triggerRef` 记成自身并调用同一个 `openViewer(0, trigger)`，于是可浏览全部 30 / 15 张而不用把照片都挂到树上；关闭后焦点回到相册按钮。树上的吊坠以 `photoIndex` 为起点打开同一数组，翻图按全部相册池循环。图片触发 `error` 时记入 `failedPhotos`：吊坠内与查看层都改为线描破图图标（不显示任何文字），用 `aria-hidden` 标记图标并用 `aria-label` / `.sr-only` 说明暂时无法显示，不出现浏览器破图标记。
- 减少动效：`FinaleCanvas` 不启动 rAF，直接以 `entryElapsed = 10` 绘制完整亮灯、静止星与雪的终态；`finale.css` 的 reduce 分支取消吊坠与查看层动画、关闭过渡与 hover 放大，图标操作区直接可见。查看层的打开 / 关闭仍可键盘操作。

### 桌面周边装饰分层

- **四季两翼**（`WingDecor` + `wings.css`）：`buildWingMotifs` 为每个装饰位派生 `motion`（`sway / float / twinkle / drift`）与负延迟；组件把定位 `transform` 留到外层 `<g>`，动效放到内层 `.wing-motif__inner`，避免 CSS transform 覆盖 SVG 定位。`hover` 不参与；只做小幅度旋转 / 位移与透明度变化。`<1024px` 由 `.wings { display: none }` 整体隐藏，故事页两翼仍只在 ≥1700px 出现。
- **冬季故事角饰**（`FestiveEdges` + `festive.css`）：≥1024px 显示，两个角各复用同一套 `360 × 230` 松枝线稿（右侧 `scaleX(-1)` 镜像）；枝干沿三条三次贝塞尔曲线按种子生成松针、暖灯与星芒，三组垂挂彩球带轻微摆动。底部雪堆 ≥1280px 才出现，避免压到页脚；1200–1699px 在两侧外缘各挂一条 `100 × 640` 垂藤松枝（`lib/festiveDecor.ts` 的 `buildVine(seed)`，波浪主枝 + 松针 + 暖灯 + 星 / 雪花 / 星芒挂饰），≥1700px 隐藏并由两翼线稿接管；≥1200px 在页脚文字行下方居中铺一条 `900 × 56` 扁平松枝横带（`buildSwag(seed)`，两股下垂弧枝、松针、暖灯与三枚垂线挂饰，`bottom: -4px` 落在页脚链接下方不压字）。超宽屏 ≥1700px 与两翼叠加时角饰透明度降到 `.58`、雪堆 `.55`。尘埃与雪粒位于 `z-index: 1`，低于主景 / 文案 / 页脚，不接收指针事件。
- **中央舞台背景与视差**（`WinterStoryPage` + `story.css` + `usePointerParallax`）：桌面端中景高度统一为 `--scene-h`（`story__center` 按 44vh/50vh 与末幕祝词、农历节日分档覆盖，`svg.scene` 与舞台共用）。`.story__backdrop` 挂在 `.story__center` 上、不随切幕重挂载：`::before` 是 20px 细点阵（径向遮罩淡出，参考 GitHub 首页中央聚光底纹），`::after` 是 190% 宽度的米白暖光呼吸动画 `storySpot`（9s），`.story__orbit` 是 `560 × 560` 星环雪轨——旧金虚线外环 + 极淡内环 + 12 个旧金 / 松绿节点（小雪花、五角星、星芒与圆点），`storyOrbit` 140s 匀速公转、节点各自 `orbitTwinkle` 闪烁，减少动效时全部静止。`usePointerParallax(!prefersReduced)` 在 `(pointer: fine)` 时用 rAF 节流把指针位置写入根元素 `--parallax-x / -y`（-1..1），CSS 以 `translate` 独立属性给角饰（±8px）、垂藤（±7px）、雪堆（∓4px）、底枝（±5px）和舞台背景（∓10px / ∓7px）做分层微移；触屏、减少动效或离开窗口时归零。`story.css` 减少动效分支同时关闭 `storySpot / storyOrbit / orbitTwinkle`。
- **层叠关系**：背景 Canvas `z-index: 0` → 两翼与角饰 `z-index: 1` → 主景 `2` → 页眉 / 文案 / 页脚 `3` → 重播 `7` → 换页交接层 `.page-motion` `8`；终章是独立的 `z-index: 6` 全屏层，其内部查看层为 `30`。交接层只动 `transform / opacity` 与纯色纸灯的 `clip-path`，没有持续循环。

## 9. 时光轴与四季图鉴

### 时光轴 `#/timeline`

- `lib/timeline.ts` 是纯函数层：`buildTimeline(photos, meta)` 用 `parseDayKey` 校验拍摄日期，按 `YYYY-MM` 倒序分组、组内按日号倒序（同日按文件名稳定排序），没有有效日期的照片归入末尾 `undated` 组；`filterTimeline` 按季节筛选并剔除空月份（`undated` 只在“全部”里出现）；`timelinePhotos` 摊平成灯箱顺序；`countTimelineBySeason` 给筛选按钮提供数量。
- `TimelinePage` 用 `useMemo` 管分组与筛选状态，`useLayoutEffect` 只在活动页设置页签标题；纸面主题由 `App` 按路由统一给出。筛选切换时关闭灯箱、把滚动容器 `.page` 滚回顶部，并靠 `key={filter}` 触发列表整体的 `timelineSwitch` 淡入。
- 滚动显现：effect 查询 `[data-reveal]` 卡片，用 `IntersectionObserver`（`root` 为 `.page` 滚动容器）在卡片进入视口时加 `.is-visible` 并 `unobserve`；卡片用 `--reveal-delay` 做组内错峰上浮，减少动效或无 `IntersectionObserver` 时直接显示。
- 卡片悬停上浮 4px、图片放大 1.07 并恢复饱和度；键盘焦点用金色外描边。点击卡片只打开灯箱，不直接跳页，灯箱里提供「打开这一天 →」。

### 灯箱 `PhotoLightbox`

- 挂载时保存 `document.activeElement`、把 `.page` 的 `overflow` 设为 `hidden`、聚焦关闭按钮；卸载时恢复滚动与焦点（回到触发的卡片）。
- 键盘：`Escape` 关闭、`←/→` 上一张 / 下一张（循环）、`Tab` 在灯箱内按钮与链接之间循环焦点；触摸 / 触控笔左右滑动超过 48px 翻页，点击遮罩关闭。
- 图片与说明用 `key={entry.src}` 重挂触发 `lightboxPhoto` 缩放淡入；面板和遮罩分别用 `lightboxPanel / lightboxFade`。减少动效时全部关闭。

### 四季图鉴 `#/scenes[/季节]`

- `#/scenes` 跟随今天季节；`#/scenes/spring|summer|autumn|winter` 指定季节，非法参数回落到主页。`App` 对 `scenes → scenes` 原地更新视图（不创建交接层），`lib/routeTheme.ts` 的 `themeForRoute` 用该季节的示例月份生成纸面配方，切标签时页面纸色与 `--gold / --pine` 等变量跟着切换。
- `GalleryPage` 每个季节固定 8 个模板（桌面端 4×2 卡片网格）；卡片是独立的 `GalleryCard`，用固定 `GALLERY_ANIM` 构建 `SeasonScene`，所以进入页面、切换季节（`ul` 的 `key` 含季节与 `runId`）都会重放描线与装饰入场。`useBodyLive(runId)` 负责「重播全部描线」时的类重置与回流。
- 点击单张卡片：`bumps[id] + 1` → 卡片 `key` 变化而重挂，种子按 `SEASON_SALT ^ 卡序号 ^ bump` 重新派生，换一个构图并重播；其余卡片不动。冬季卡片用 `galleryPhotos(id, seed)` 从 `STATIC_PHOTOS` 按槽位数取连续照片，直接展示照片嵌入场景的效果；图池为空时返回 `null` 走回落。
- 卡片复用故事模式的冬季取景系数（`.gallery__frame .scene__art` 共享 `.scene-wrap[data-scene]` 的 `--art-*` 变量），但外框 `overflow: hidden` 把雪橇缰绳等越界笔触裁在圆角画框内。
- 两个新页面都只做客户端状态与 hash 路由，不新增依赖；减少动效下关闭显现、悬停、切换与灯箱动画。

### 年度概览 `#/year[/YYYY]`

- `lib/year.ts` 的 `buildYearSummary(year, byDay)` 循环 12 个月，用 `monthDays` 取当月日期、`holidayOf` 标记节日、从 `PHOTO_BY_DAY` 读当天照片数，产出 `YearSummary`（总照片、有照片天数、有照片月份数、最活跃月份与每月 `cells`）；并列最多时取较早月份；`seasonTotals` 按季节累加照片数供分布条使用。空年份同样生成十二月全空数据。
- `YearPage` 用 `key={displayYear}` 让年度视图整体重挂，触发 `yearViewIn`、统计卡 `yearTileIn`、季节条 `yearBar`（宽度由 `--bar-ratio` 决定，`scaleX(0→1)`，按 `--bar-delay` 错峰）与十二个月卡片 `yearMonthIn`（按 `--reveal-delay` 错峰）。月份卡片用固定 7 列圆点阵表示每天的照片热度（1 / 2 / 3+ 张三级金点，节日带金圈），悬停上浮；点击进入 `#/days/YYYY-MM`。
- 年份导航 `#/year/{year±1}` 与「回到今年」通过 Hash 切换，`App` 对 `year → year` 原地更新 view，不创建交接层。

### 滚动进度条 `ScrollProgress`

- 组件贴在页面内容最前，挂载时找到最近的 `.page` 滚动容器，监听其 `scroll`（passive）、窗口 `resize` 与 `ResizeObserver`；每次更新把 `scrollTop / (scrollHeight - clientHeight)` 写进 `--progress`，同时把自身 `top` 设为 `scrollTop` 抵消滚动，保证进度条视觉上始终贴在视口顶部。`base.css` 用 `::before` + `scaleX(var(--progress))` 画 2px 金色线，`left: calc(50% - 50vw); width: 100vw` 铺满视口宽。
- 已接入 `DaysPage`、`TimelinePage`、`YearPage`、`GalleryPage`、`WishPage`、`AboutPage`；减少动效下去掉过渡。进度条元素 `aria-hidden`，不改变页面阅读顺序。

### 祝福卡 `#/wish`

- 纯逻辑集中在 `lib/wishCard.ts`：`clampWishText / clampSignature` 截断字数（60 / 16）；`wishTextOf / nextWishText` 取默认与轮换该季祝词；`wishSceneSeed(season, sceneId)` 用季节序号与模板序号哈希出稳定构图种子；`photoTiltOf(src)` 按图片地址稳定派生 -4°～4° 倾角；`formatWishCard` 生成复制文本（空文案 / 空落款有兜底）；`randomWishDraft` 保证换到不同于当前的季节、该季随机主景、随机图池照片与随机预置文案。
- `WishPage` 的草稿 `WishDraft { season, sceneId, photoSrc, text, signature }` 从 `localStorage` 懒加载（校验字段合法性，损坏时回退到今天的季节），每次变更写回；无痕模式或存储被禁用时静默忽略。
- 预览卡片 `.wish-card[data-season]` 自带四套季节变量（`--gold / --pine / --ink / --line / --paper* / --scene-fill / --glow`），内部 `SeasonScene` 与文字直接继承，切换季节即换色；`SeasonScene` 的冬季取景变量同样作用于 `.wish-card__scene .scene__art`。切季节 / 主景 / 「换一套搭配」会 `runId + 1` 并更换场景 `key`，`useBodyLive(runId)` 重置 `body` 类后重新播放主景描线与装饰入场；配图 `key={src}` 触发 `wishPhotoIn` 缩放弹入。
- 复制：优先 `navigator.clipboard.writeText`，失败时退回临时 `textarea + execCommand('copy')`；结果写入 `CopyState`（按钮短暂显示「已复制祝福」并触发 `wishCopyPop`，失败时 `aria-live` 区域提示手动复制），1.8 秒后恢复。
- 注意命名空间：页面根类名用 `.wishpage`，避免与单页祝词层 `.wish`（`styles/scenes.css` 的固定定位样式）冲突。

### 关于与玩法 `#/about`

- 纯展示页，数据来自 `SEASONS`、`STATIC_PHOTOS` 与本地常量（玩法指南、快捷键、页面地图）；结构为引言统计卡、四季卡片（链接到 `#/scenes/{season}`，圆标使用该季 `canvas.accent`）、玩法指南、快捷键键帽表、照片与自定义步骤、无障碍说明与页面地图。
- 滚动显现沿用时光轴的 IntersectionObserver 模式：`[data-reveal]` 进入视口后加 `.is-visible`，`--reveal-delay` 负责组内错峰；`.about [data-reveal]` 的位移与淡入由 `about.css` 控制。页脚与各页头部导航都增加了「祝福卡」「关于」入口；移动端页脚收窄左右内边距与链接间距，保持两行排布且不与「重播」按钮重叠。

## 10. 扩展指南

### 给冬季模板加照片槽位

1. 在 `lib/scenePhotoSlots.ts` 的 `WINTER_PHOTO_SLOTS[sceneId]` 里加一项锚点：`cx / cy / width / height / shape / at / sway? / frame?`（坐标是 viewBox `0 0 300 470` 的未镜像坐标，`frame` 用槽位中心为原点的局部坐标）。
2. 在对应 `scenes/templates/winter.ts` 的 builder 返回对象里加 `photos: withFallbacks(sceneId, ...)`，为每个锚点补 `fallback` 图元；把原先对应的 `decor` 块删掉，避免有照片时叠两层。
3. 若槽位需要模板自己的线稿框住照片（如窗棂、挂绳），把线稿加进 `lines`（注意 `sceneSchedule.test.ts` 的 `lines.length ≤ 20` 上限）；照片层会渲染在描线之下。
4. 不需要改 `winterStory.ts`：槽位数直接从 `WINTER_PHOTO_SLOTS` 长度读取，故事会自动把新槽位纳入分配。
5. 若改动会扩大/缩小模板主体范围（外轮廓、地面装饰、照片槽位尺寸），同步更新 `styles/story.css` 里该模板的 `--art-x / --art-y / --art-s` 取景系数；模板若有顶星并希望显示星环，给该装饰加 `className: 'star'`。

### 新增一幅每日主景变体

在对应 `scenes/*.tsx` 里根据 `variant` 增加一组路径或元素，并同步把 `src/config.ts` 中该季节的 `variants` 加一。日期种子会自动开始选择新变体。

### 调整每日抽图规则

改 `src/lib/daily.ts`：

- `LAYOUTS_BY_COUNT`：每个张数允许哪些布局；
- `makeAnim`：动画参数的取值范围；
- `buildDayPlan` 中 `count` 的公式与 `PHOTO_SALT`。

### 新增布局模板

1. 在 `src/types.ts` 的 `LayoutVariant` 里加 id。
2. 在 `src/lib/layout.ts` 的 `layoutPhotos` 中加分支，并在 `SHAPES_BY_LAYOUT` 里给它一组外框候选。
3. 在 `LAYOUTS_BY_COUNT` 里把它分配给某个张数。
4. 在 `src/__tests__/layout.test.ts` 的 `CASES` 中补一组断言。

### 新增一种相框样式

1. 在 `src/types.ts` 对应的联合类型（`FrameShape` / `FrameFinish` / `FrameFilter` / `FrameReveal` …）里加取值。
2. 在 `src/lib/layout.ts` 的候选数组里放进这个取值（国内布局可用重复项调权重）；若与某个形状冲突，在 `decorate()` 里加一条白名单。
3. 在 `src/styles/frames.css` 写一条 `[data-xxx="新值"]` 规则；新入场方式还要加 `@keyframes` 并在 `body.live .frame[data-reveal=…]` 里挂上。
4. 同步 `src/__tests__/layout.test.ts` 的枚举数组断言。

### 调整单页的入场节奏

- 标题 / 花纹 / 副标题的延迟在 `Masthead` 读取 `TIMELINE.intro`，逐字步长来自当日 `AnimPreset.titleStep`；
- 主景描线基准是 `CONFIG.treeBase`（`TIMELINE.tree` 以它为原点）；
- 照片整体入场时刻是 `TIMELINE.photos`，`PhotoFrame` 把它叠加到 `placement.delay`；
- 祝词淡入是 `src/styles/scenes.css` 里 `body.live .wish` 的 `animation-delay`；
- 重播由 `CardPage` 的 `runId` 驱动，不新增状态机。

### 调整每日背景

- 取值范围与字段在 `src/lib/background.ts` 的 `backgroundRecipe`；改完同步 `src/__tests__/background.test.ts` 的范围断言。
- 纸面效果在 `src/styles/season.css` 的多层渐变里；Canvas 效果在 `useBackgroundCanvas.ts` 的 `buildDeco` / `frame`。
- 点缀层形态由 `pickAccent` 决定，候选表是 `src/config.ts` 各季的 `accents`。

### 新增一种背景点缀形态

1. `src/types.ts` 的 `AccentKind` 加成员，并在 `AccentDeco` 里补对应接口与数组。
2. `src/config.ts` 四季的 `accents` 把新成员放进候选，保留 `none` 作为安静日。
3. `useBackgroundCanvas.ts`：`buildAccent` 加生成分支，`frame` 里按图层顺序插入绘制。
4. 只用 `globalAlpha` + 基本图元，不要用 `shadowBlur` / `ctx.filter`；`reduce` 下不生成。

### 新增一种主景持续动画

动画必须挂在 `body.scene-on` 下，并用 `calc(时长 * var(--day-ambient, 1))` 让节奏随日期变化。若目标元素的 `transform` 已被入场动画（`pop` / `sunIn` / `starIn`）或内联 `transform` 占用，要在场景组件里加一层内层 `<g>`（现有 `bell__swing` / `blossom__sway` / `leaf__sway` 即为此用）。新增后同步 `tree.css` 与 `scenes.css` 两处 `prefers-reduced-motion` 终态。

### 调整照片归属规则

- 解析与兜底优先级在 `vite-plugin-photos.ts` 的 `pickTakenAt`；手动日期（`source: "manual"`）由 `syncManifest` 用 `public/photos/.photo-days.json` 覆盖。
- 「当天优先 / 全池回退」在 `src/lib/photoDates.ts` 的 `pickPhotoPool`。
- 新增来源类型时同步 `PhotoSource`、`SOURCE_LABEL` 与 `photos.json` 的 `items`。
- 落盘文件名在 `vite-plugin-photos.ts` 的 `uniqueName`：只追加 `-1/-2` 序号，**不加时间戳前缀**，否则文件名里的日期会被覆盖。

### 调整单日页翻页

`src/lib/photoDates.ts` 的 `stepPhotoDay(dayKey, days, delta)` 是唯一翻页规则：命中取 `index ± 1`，未命中取插入点两侧，越界返回 `null`。`CardPage` 用 `PHOTO_DAY_LIST`（`src/lib/photos.ts`，模块加载时排序一次）调用它，再把 `prevPhoto / nextPhoto / photoIndex / photoTotal` 传给 `Footer`；`Footer` 只负责渲染，无值时段渲染为 `.is-off` 且不可点。

想改回自然日翻页，只需在 `CardPage` 里把 `stepPhotoDay` 换成 `dayInfo(new Date(day.year, day.month - 1, day.day + delta))`。

### 新增节日

1. 在 `src/lib/holidays.ts` 的 `HOLIDAYS` 加一项：`label` 与日期来源三选一——`dates`（公历 `MM-DD`）、`lunar`（农历 `MM-DD`）、`eve: true`（除夕）；可选 `accent` / `tint` / `wish`。
2. `useDayInfo` 会自动写 `body[data-holiday]` 与 `--holiday-tint`；`Masthead` 自动渲染徽标（农历节日另加 `.masthead__lunar` 小字）；`DaysPage` 自动标出节日小字；`daily.ts` 优先使用 `wish`。
3. `accent` 会覆盖当天的 `pickAccent` 结果（`CardPage` 通过 `holidayAccent` 传给 `useBackgroundCanvas`）。
4. `holidayOf` 的解析顺序：公历 `MM-DD` → 农历 `MM-DD`（`isLeap` 为真直接跳过）→ 除夕。**同一天公历优先**，所以不要指望公历与农历节日同日各出一个徽标；2024–2035 的撞日只有 2031-01-01 与 2033-02-14。
5. 农历换算在 `src/lib/lunar.ts`：`solarlunar` 覆盖 1900–2100，越界或返回 `-1` 时 `lunarOf` 给 `null`，公历节日与页面本身不受影响。除夕用「次日为正月初一」判定，不写死腊月三十。
6. 24 节气：`solarlunar` 的 `solar2lunar()` 已返回 `isTerm` / `term`，需要时在 `lunar.ts` 暴露字段即可，无需再引库。

### 新增季节主题

`Season` 目前固定为四季，若要做更细的节气主题，需要同时扩展 `Season` 联合类型、`SEASONS`、`seasonOf`、`scenes` 调度与 `season.css` 的 `body[data-season]` 规则。不建议只加 CSS 不加场景。

### 换主题色

- 四季基础色在 `src/styles/season.css` 的 `body[data-season]` 中。
- 默认值在 `src/styles/base.css` 的 `:root`。
- Canvas 颜色在 `src/config.ts` 的 `SEASONS[*].canvas`，不要在 `useBackgroundCanvas.ts` 里硬编码。

### 加背景音乐

见 [docs/dependencies.md](docs/dependencies.md) 的 Howler 小节。必须在用户手势（点击「重播」或任意按钮）之后再 `play()`。

## 11. 边界与不做的部分

- 不做 SSR / 完整路由 / i18n：只有 `#/`、`#/days`、`#/day/…`、`#/timeline`、`#/year[/YYYY]`、`#/scenes[/季节]`、`#/wish`、`#/about`、`#/upload` 几个 hash 入口，兼容静态子路径即可。
- 不做后端 / 数据库：照片存项目目录，开发模式写盘，部署后只读。
- 不用 CSS Modules / Tailwind：现有 CSS 文件与 `body` 状态类、季节变量强耦合，改造成本高、收益低。
- 不引入动画库：描线、弹入、漂浮已由 CSS 完成，GSAP 只在需要复杂时间轴编排或滚动驱动时才值得引入。
- 不做 365 套独立场景：每日差异来自组合式随机与背景配方，而不是逐日手写；冬季故事也只写 8 幕的固定叙事骨架，由种子换场景变体与旁白，不按天写剧本。
- 不承诺 HEIC：浏览器无法直接显示，且需要额外转码；HEIC 照片请先转成 JPEG 再放入图池。

## 12. 飞牛只读服务与打包

- `server/` 是与 React 无关的最小 Node HTTP 服务（`node:http` + `node:fs`）：`config.ts` 校验网关前缀与 Socket 路径，`http.ts` 处理前缀 308、静态文件与路径安全、缓存头与 `405`，`healthcheck-core.ts` 向 `/healthz` 探测，`index.ts` 负责监听、SIGTERM 优雅退出与 Socket 清理。日志写标准输出，由 `cmd/main` 重定向到 `${TRIM_PKGVAR}/app.log`。
- `dist/web/` 由 Vite 产出（`outDir: dist/web`，`base: './'`，可用 `VITE_BASE_PATH` 覆盖），`dist/server/` 由 `tsc -p tsconfig.server.json` 产出；`npm run build` 仍需 Node，不依赖 Bun。
- `manifest`、`config/privilege`、`cmd/*`、`app/ui/config` 与 `scripts/pack-fnos.mjs` / `pack-aot.mjs` 对应 fnOS 原生 FPK 的两种服务端布局（`bunjs` 运行时或 Bun AOT 独立可执行文件）。完整路径表、命令与真机验收清单见 `docs/fnos-packaging.md`。
