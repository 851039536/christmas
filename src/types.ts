export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

/** 主景模板 id：每季 8 个，由 sceneSchedule 按日期轮换 */
export type SceneId =
  | 'winter-tree'
  | 'winter-snowman'
  | 'winter-cottage'
  | 'winter-wreath'
  | 'winter-sleigh'
  | 'winter-lantern'
  | 'winter-hearth'
  | 'winter-village'
  | 'spring-branch'
  | 'spring-bouquet'
  | 'spring-tree'
  | 'spring-kite'
  | 'spring-willow'
  | 'spring-mushroom'
  | 'spring-windmill'
  | 'spring-boat'
  | 'summer-sail'
  | 'summer-sunflower'
  | 'summer-pond'
  | 'summer-chime'
  | 'summer-beach'
  | 'summer-camp'
  | 'summer-melon'
  | 'summer-rainbow'
  | 'autumn-maple'
  | 'autumn-ginkgo'
  | 'autumn-harvest'
  | 'autumn-persimmon'
  | 'autumn-reeds'
  | 'autumn-swing'
  | 'autumn-moon'
  | 'autumn-bicycle';

/** 当日主景：模板 id + 参数种子 */
export interface SceneRef {
  id: SceneId;
  seed: number;
}

export type LayoutVariant =
  | 'hero-left'
  | 'hero-right'
  | 'scatter'
  | 'duo-split'
  | 'duo-stack'
  | 'triptych-arc'
  | 'filmstrip';

export type FrameShape =
  | 'circle'
  | 'rounded'
  | 'polaroid'
  | 'arch'
  | 'oval'
  | 'stamp'
  | 'film';

/** 外框描边：素边 / 金边 / 双线 / 虚线 */
export type FrameFinish = 'plain' | 'gilt' | 'double' | 'dashed';

/** 胶带贴纸：不贴 / 上方两条 / 一角斜贴 */
export type FrameTape = 'none' | 'top' | 'corner';

/** 照片色调：原色 / 偏暖 / 偏冷 / 黑白 / 褪色 */
export type FrameFilter = 'none' | 'warm' | 'cool' | 'mono' | 'fade';

/** 入场方式：位移 / 缩放 / 旋转 / 翻转 / 落下 */
export type FrameReveal = 'drift' | 'zoom' | 'spin' | 'flip' | 'drop';

/** 角标：编号 / 不显示 / 宽字距 */
export type FrameCaption = 'index' | 'none' | 'wide';

/** 投影：轻 / 悬浮 / 深 */
export type FrameShadow = 'soft' | 'lift' | 'deep';

export type EnterDir = 'left' | 'right' | 'up' | 'down' | 'scale';

export type DrawOrder = 'forward' | 'reverse' | 'split';

export type ParticleKind = 'petal' | 'leaf' | 'snow' | 'firefly';

/** 每日背景点缀层：与季节粒子叠加，由日期种子从季节候选中挑一个 */
export type AccentKind = 'none' | 'aurora' | 'meteors' | 'bokeh' | 'wind' | 'flurry';

export interface DayInfo {
  year: number;
  month: number;
  day: number;
  weekday: string;
  season: Season;
  /** 由年月日组成的确定性种子 */
  seed: number;
  /** YYYY-MM-DD */
  key: string;
}

export interface AnimPreset {
  /** 标题逐字延迟（秒） */
  titleStep: number;
  /** 相框入场方向 */
  enter: EnterDir;
  /** 相框依次入场间隔（秒） */
  stagger: number;
  /** 漂浮周期（秒） */
  floatDur: number;
  /** 漂浮振幅（px） */
  floatAmp: number;
  /** 静态倾角上限（度） */
  tilt: number;
  /** 主景描线顺序 */
  drawOrder: DrawOrder;
}

export type PhotoSource = 'exif' | 'filename' | 'mtime' | 'manual' | 'none';

export interface PhotoMeta {
  /** 相对 public/ 的 URL，例如 photos/a.jpg */
  src: string;
  /** 拍摄日期 YYYY-MM-DD，无法识别时为 null */
  takenAt: string | null;
  /** 日期来源，用于照片管理页标注 */
  source: PhotoSource;
}

export interface CanvasTheme {
  star: string;
  dust: string;
  particle: string;
  /** 次级粒子色（冬季雪花双色里的松绿灰；未填时回落 particle） */
  particleAlt?: string;
  horizon: string;
  halo: string;
  /** 每日点缀层（极光 / 流星 / 光斑 / 风带）颜色 */
  accent: string;
}

export interface SeasonTheme {
  /** 单字季节，如「春」 */
  name: string;
  /** 英文名，如 Spring */
  en: string;
  /** 主标题 */
  title: string;
  /** 中文副标题 */
  sub: string;
  /** 祝福层落款 */
  wishTitle: string;
  /** 每日祝词候选 */
  wish: string[];
  canvas: CanvasTheme;
  particle: ParticleKind;
  /** 主景模板候选（每季 8 个） */
  sceneIds: readonly SceneId[];
  /** 每日背景点缀层候选，含 none 表示“安静的一天” */
  accents: AccentKind[];
}

export interface DayPlan {
  day: DayInfo;
  season: Season;
  /** 当日主景模板与参数种子 */
  scene: SceneRef;
  wish: string;
  /** 当日展示的照片，1–3 张；图池为空时为空数组 */
  photos: string[];
  /** 照片布局模板，按张数匹配 */
  layout: LayoutVariant;
  /** 入场 / 漂浮 / 描线参数 */
  anim: AnimPreset;
}

export interface Star {
  x: number;
  y: number;
  r: number;
  o: number;
  ph: number;
  at: number;
  big: boolean;
}

export interface Dust {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  a: number;
  ph: number;
}

export interface Particle extends Dust {
  rot: number;
  spin: number;
  at: number;
  kind: ParticleKind;
  /** 冬季雪花景深层：0 远（圆点）/ 1 中（线描）/ 2 近（线描带分叉） */
  layer?: 0 | 1 | 2;
  /** 双色雪花的色号：0 主色 / 1 辅色 */
  tone?: 0 | 1;
  /** 横向摆动速度幅值（px/s），乘以 dt 累加，保证不同刷新率表现一致 */
  sway?: number;
  /** 摆动角速度（rad/s） */
  swaySpeed?: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Halo {
  x: number;
  y: number;
  r: number;
}

export interface SceneBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface AuroraBand {
  /** 光带中心的纵向位置 */
  y: number;
  /** 上下摆幅（px） */
  amp: number;
  /** 光带厚度（px） */
  th: number;
  ph: number;
  speed: number;
}

export interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 尾迹长度（px） */
  len: number;
  /** > 0 表示还在等待下一次出现 */
  wait: number;
}

export interface Bokeh {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  a: number;
  ph: number;
}

export interface WindRibbon {
  y: number;
  amp: number;
  ph: number;
  speed: number;
  /** 线宽（px） */
  width: number;
}

/** 阵雪：一阵同向斜扫的细雪，每一片按封闭公式在阵风窗口内从视口一侧掠到另一侧 */
export interface FlurryFlake {
  /** 阵风出发位置（起点在视口外） */
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  /** 卷动摆幅（px） */
  sway: number;
  ph: number;
  spin: number;
  rot: number;
  a: number;
  /** 同一阵风里错峰出发的延迟（秒） */
  delay: number;
  /** 从进场到离场的存活时长（秒） */
  life: number;
  /** 0 远层圆点 / 1 线描小雪花 */
  layer: 0 | 1;
  tone: 0 | 1;
}

export interface AccentDeco {
  aurora: AuroraBand[];
  meteors: Meteor[];
  bokeh: Bokeh[];
  wind: WindRibbon[];
  flurry: FlurryFlake[];
}

export interface Deco {
  stars: Star[];
  dust: Dust[];
  particles: Particle[];
  horizon: Point[];
  halo: Halo | null;
  accent: AccentDeco;
  groundY: number;
}

export interface FramePlacement {
  x: number;
  y: number;
  size: number;
  /** 旋转角度（度） */
  rot: number;
  /** 入场位移（px） */
  fx: number;
  fy: number;
  /** 漂浮动画负延迟（秒） */
  bob: number;
  /** 入场延迟（秒） */
  delay: number;
  shape: FrameShape;
  finish: FrameFinish;
  tape: FrameTape;
  filter: FrameFilter;
  reveal: FrameReveal;
  caption: FrameCaption;
  shadow: FrameShadow;
}
