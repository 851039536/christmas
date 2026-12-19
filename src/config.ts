import type { Season, SeasonTheme } from './types';

/**
 * 全局配置：照片目录 / 主景基准。
 * 季节主题集中在 SEASONS，改这里即可换掉整季的配色与文案。
 */
export const CONFIG: {
  photoMaxMB: number;
  treeBase: number;
} = {
  // 单张上传大小上限（MB），开发上传接口同样使用
  photoMaxMB: 15,

  // 主景描线的绝对基准（时间轴里场景从 2.0s 开始）
  treeBase: 2.0
};

/** 移动端断点（px）：与各 CSS 文件的 @media (max-width: 640px) 保持一致 */
export const MOBILE_BP = 640;

/** 宽屏断点（px）：与各 CSS 文件的 @media (min-width: 1024px) 保持一致 */
export const WIDE_BP = 1024;

/** 单页动画的绝对时间轴（秒） */
export const TIMELINE = {
  bg: { stars: 0.15, starStep: 0.06, horizon: 0.65, halo: 1.05, accent: 1.4 },
  intro: { orn: 0.55, sub: 0.7, holiday: 0.62, lunar: 0.72 },
  tree: { ornStart: 3.15, ornStep: 0.07, star: 3.12 },
  /** 照片开始入场的时刻，压在主景描线中段 */
  photos: 1.1
} as const;

/**
 * 整页交接：四种纸艺形态随机选一种，目标纸色先盖满视口，再换页并揭开。
 * 时长只在这里维护，App 写成过渡层上的 --motion-cover / --motion-reveal；
 * CSS 动画自身报完成，JS 定时器只在动画事件丢失时兜底。
 */
export const PAGE_MOTION = {
  coverMs: 220,
  revealMs: 280,
  choices: ['veil', 'shutters', 'sweep', 'iris']
} as const;

/** 页内照片轮换：间隔 = intervalSec + 0–jitterMs 的日期抖动，交叉淡入 fadeMs */
export const PHOTO_SWAP = {
  intervalSec: 9,
  jitterMs: 2000,
  fadeMs: 700
} as const;

/** 冬季圣诞故事：每幕停留时长、翻幕入场时长与触摸滑动阈值 */
export const STORY = {
  /** 每幕自动推进间隔（毫秒）；8 幕一轮约 24 秒，减少动态效果时不自动推进 */
  actMs: 3000,
  /** 幕切换的入场动画时长（毫秒），由 --story-act 传给 CSS */
  enterMs: 520,
  /** 触摸横向滑动翻幕阈值（px） */
  swipePx: 48
} as const;

/**
 * 终章全屏圣诞树：相册页最多取桌面 30 / 窄屏 15 张供轮看，
 * 真正挂上树的回忆吊坠只留桌面 9 / 紧凑 5 枚。
 */
export const TREE_FINALE = {
  maxPhotos: 30,
  compactPhotos: 15,
  ornaments: 9,
  compactOrnaments: 5
} as const;

export const SEASONS: Record<Season, SeasonTheme> = {
  spring: {
    name: '春',
    en: 'Spring',
    title: 'Hello Spring',
    sub: '春安',
    wishTitle: 'HELLO SPRING',
    wish: ['愿你像春天一样，慢慢长高，慢慢开花。', '谢谢你来到我们身边，让平常的日子有了花开的声音。', '等一场花开，也等你又长大一点。'],
    canvas: {
      star: '#c9a1ac',
      dust: '#b8a99a',
      particle: '#d79aa8',
      horizon: 'rgba(150, 140, 120, .28)',
      halo: 'rgba(193, 128, 146, .18)',
      accent: '#d9a2b1'
    },
    particle: 'petal',
    sceneIds: [
      'spring-branch',
      'spring-bouquet',
      'spring-tree',
      'spring-kite',
      'spring-willow',
      'spring-mushroom',
      'spring-windmill',
      'spring-boat'
    ],
    accents: ['bokeh', 'wind', 'none']
  },
  summer: {
    name: '夏',
    en: 'Summer',
    title: 'Summer Days',
    sub: '夏祺',
    wishTitle: 'SUMMER DAYS',
    wish: ['愿你跑过夏天，带着一身阳光回家。', '夏天的风很长，够我们把今天玩很久。', '愿这个夏天，有风有光，还有牵着你回家的路。'],
    canvas: {
      star: '#8fb5b4',
      dust: '#9aada6',
      particle: '#e2c47a',
      horizon: 'rgba(110, 140, 140, .26)',
      halo: 'rgba(79, 143, 151, .16)',
      accent: '#e2c47a'
    },
    particle: 'firefly',
    sceneIds: [
      'summer-sail',
      'summer-sunflower',
      'summer-pond',
      'summer-chime',
      'summer-beach',
      'summer-camp',
      'summer-melon',
      'summer-rainbow'
    ],
    accents: ['meteors', 'bokeh', 'wind', 'none']
  },
  autumn: {
    name: '秋',
    en: 'Autumn',
    title: 'Autumn Light',
    sub: '秋绥',
    wishTitle: 'AUTUMN LIGHT',
    wish: ['愿你在秋天捡到第一片落叶，也捡到小小的欢喜。', '你看世界的样子，就是我们最喜欢的风景。', '把秋天过成温柔的颜色，也把今天好好收藏。'],
    canvas: {
      star: '#c3a377',
      dust: '#b3a18a',
      particle: '#c07a4a',
      horizon: 'rgba(140, 115, 85, .28)',
      halo: 'rgba(181, 114, 63, .16)',
      accent: '#c07a4a'
    },
    particle: 'leaf',
    sceneIds: [
      'autumn-maple',
      'autumn-ginkgo',
      'autumn-harvest',
      'autumn-persimmon',
      'autumn-reeds',
      'autumn-swing',
      'autumn-moon',
      'autumn-bicycle'
    ],
    accents: ['wind', 'meteors', 'none']
  },
  winter: {
    name: '冬',
    en: 'Winter',
    title: 'Winter Days',
    sub: '冬日安暖',
    wishTitle: 'WINTER DAYS & WARM MOMENTS',
    wish: ['愿这个冬天，我们围坐在一起，把平凡的日子过成礼物。', '又长高了一点的你，是我们今年最好的礼物。', '愿灯火可亲，愿来年胜意。'],
    canvas: {
      star: '#a08a5e',
      dust: '#ad9f88',
      particle: '#b39a72',
      particleAlt: '#98aa99',
      horizon: 'rgba(120, 110, 92, .30)',
      halo: 'rgba(178, 145, 90, .16)',
      accent: '#9bb5a8'
    },
    particle: 'snow',
    sceneIds: [
      'winter-tree',
      'winter-snowman',
      'winter-wreath',
      'winter-cottage',
      'winter-hearth',
      'winter-sleigh',
      'winter-village',
      'winter-lantern'
    ],
    accents: ['flurry', 'aurora', 'meteors', 'bokeh', 'none']
  }
};
