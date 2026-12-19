import { TREE_FINALE } from '../config';
import { hashSeed, mulberry32, shuffle } from './random';

/**
 * 终章场景的几何计划。画布与照片按钮都从这里取坐标，
 * 因此树上的吊坠不会因为重绘、缩放或重播而跑出枝叶。
 * 设计坐标是一张 1000×1120 的竖幅，最终按视口等比放置。
 */

export const FINALE_STAGE = { width: 1000, height: 1120 } as const;
export const FINALE_STAR = { x: 500, y: 92, radius: 41 } as const;
export const FINALE_TREE = {
  centerX: 500,
  topY: 130,
  bottomY: 1104,
  halfWidth: 490,
  tiers: 13
} as const;

export type FinaleLightTone = 'amber' | 'gold' | 'ivory' | 'rose';
export type FinaleLocketTone = 'antique' | 'berry' | 'sage';
export type FinaleLocketShape = 'circle' | 'square' | 'arch' | 'oval' | 'stamp';

export interface FinaleFrame {
  /** 设计坐标原点在视口中的位置 */
  x: number;
  y: number;
  scale: number;
  width: number;
  height: number;
}

export interface FinaleStar {
  x: number;
  y: number;
  radius: number;
}

export interface FinalePhotoAnchor {
  /** 在已选照片数组里的下标，点开看图层时也从这里开始 */
  photoIndex: number;
  /** 视口中的中心点与相框尺寸 */
  x: number;
  y: number;
  width: number;
  height: number;
  /** 轻微倾角（度） */
  tilt: number;
  /** 入场错峰（秒） */
  delay: number;
  tone: FinaleLocketTone;
  /** 每枚小相框的轮廓，整棵树上保持多样而不做成一排同款 */
  shape: FinaleLocketShape;
}

export interface FinaleLight {
  /** 设计坐标 */
  x: number;
  y: number;
  size: number;
  phase: number;
  speed: number;
  /** 0 为稳定常亮，1 为明显呼吸 */
  twinkle: number;
  tone: FinaleLightTone;
}

export interface FinaleWishTag {
  text: string;
  /** 视口中的中心点与小纸签尺寸 */
  x: number;
  y: number;
  width: number;
  height: number;
  tilt: number;
  delay: number;
  tone: FinaleLocketTone;
}

export type FinaleHangingKind = 'star' | 'bauble' | 'bell' | 'drop' | 'snow';
export type FinaleHangingTone = 'gold' | 'berry' | 'sage' | 'ivory';

export interface FinaleHangingOrnament {
  /** 设计坐标：挂点、垂下的细线长度与挂饰半径 */
  x: number;
  y: number;
  thread: number;
  size: number;
  kind: FinaleHangingKind;
  tone: FinaleHangingTone;
  /** 起摆角（度）；入场时会先大摆几下再回到这个幅度 */
  amplitude: number;
  /** 角速度（弧度 / 秒） */
  speed: number;
  phase: number;
  /** 彩球纹样：0 素面 / 1 缎带 / 2 点雪 */
  pattern: number;
}

export interface FinaleScenePlan {
  width: number;
  height: number;
  compact: boolean;
  seed: number;
  frame: FinaleFrame;
  star: FinaleStar;
  photoAnchors: FinalePhotoAnchor[];
  wishTags: FinaleWishTag[];
  hangingOrnaments: FinaleHangingOrnament[];
  lights: FinaleLight[];
}

const TAU = Math.PI * 2;
const LOCKET_SALT = 0x7a3c91e5;
const LIGHT_SALT = 0x2f7d4c63;
const SHAPE_SALT = 0x0dd5a831;
const WISH_SALT = 0x6b1e4a77;
const HANGING_SALT = 0x4b1c9e73;

const round2 = (value: number): number => Math.round(value * 100) / 100;

const WIDE_ANCHORS = [
  { x: 402, y: 350 },
  { x: 610, y: 414 },
  { x: 315, y: 548 },
  { x: 700, y: 590 },
  { x: 435, y: 700 },
  { x: 595, y: 780 },
  { x: 265, y: 850 },
  { x: 735, y: 890 },
  { x: 500, y: 965 }
] as const;

const COMPACT_ANCHORS = [
  { x: 420, y: 355 },
  { x: 625, y: 445 },
  { x: 330, y: 620 },
  { x: 690, y: 700 },
  { x: 500, y: 880 }
] as const;

const WIDE_SHAPES: readonly FinaleLocketShape[] = [
  'circle',
  'circle',
  'arch',
  'arch',
  'square',
  'square',
  'oval',
  'oval',
  'stamp'
];
const COMPACT_SHAPES: readonly FinaleLocketShape[] = ['circle', 'arch', 'square', 'oval', 'stamp'];

const WISH_SLOTS = [
  { x: 500, y: 270 },
  { x: 530, y: 520 },
  { x: 205, y: 650 },
  { x: 795, y: 690 },
  { x: 360, y: 850 },
  { x: 650, y: 985 }
] as const;
const WISH_WORDS = ['平安', '喜乐', '如愿', '常安', '顺遂', '胜意', '欢愉', '团圆'] as const;

const HANGING_HERO_SLOTS = [
  { x: 449, y: 214, kind: 'star', size: 14, thread: 30, amplitude: 16 },
  { x: 566, y: 232, kind: 'bauble', size: 10, thread: 30, amplitude: 13 },
  { x: 318, y: 402, kind: 'bell', size: 10.5, thread: 34, amplitude: 15 },
  { x: 688, y: 438, kind: 'snow', size: 10, thread: 32, amplitude: 12 },
  { x: 270, y: 570, kind: 'star', size: 14.5, thread: 34, amplitude: 17 },
  { x: 813, y: 600, kind: 'drop', size: 8.5, thread: 32, amplitude: 13 },
  { x: 356, y: 618, kind: 'bauble', size: 9.5, thread: 32, amplitude: 14 },
  { x: 620, y: 612, kind: 'star', size: 12, thread: 30, amplitude: 15 },
  { x: 190, y: 760, kind: 'bell', size: 11, thread: 36, amplitude: 15 },
  { x: 810, y: 772, kind: 'bauble', size: 10.5, thread: 34, amplitude: 13 },
  { x: 335, y: 886, kind: 'snow', size: 10.5, thread: 32, amplitude: 12 },
  { x: 592, y: 885, kind: 'star', size: 13, thread: 32, amplitude: 15 }
] as const satisfies readonly {
  x: number;
  y: number;
  kind: FinaleHangingKind;
  size: number;
  thread: number;
  amplitude: number;
}[];

const HANGING_FILLER_SLOTS = [
  { x: 505, y: 385, kind: 'drop', size: 6.5, thread: 26, amplitude: 10 },
  { x: 565, y: 480, kind: 'bauble', size: 7, thread: 26, amplitude: 11 },
  { x: 380, y: 500, kind: 'bell', size: 7, thread: 26, amplitude: 12 },
  { x: 735, y: 505, kind: 'drop', size: 6, thread: 26, amplitude: 10 },
  { x: 450, y: 565, kind: 'bell', size: 7, thread: 24, amplitude: 12 },
  { x: 750, y: 660, kind: 'drop', size: 6.5, thread: 24, amplitude: 11 },
  { x: 500, y: 720, kind: 'snow', size: 7, thread: 26, amplitude: 10 },
  { x: 665, y: 780, kind: 'star', size: 7.5, thread: 24, amplitude: 13 },
  { x: 420, y: 870, kind: 'bauble', size: 7, thread: 24, amplitude: 12 },
  { x: 555, y: 830, kind: 'bell', size: 6.5, thread: 22, amplitude: 11 },
  { x: 395, y: 1010, kind: 'drop', size: 6.5, thread: 24, amplitude: 11 },
  { x: 700, y: 1025, kind: 'bauble', size: 7, thread: 24, amplitude: 12 }
] as const satisfies readonly {
  x: number;
  y: number;
  kind: FinaleHangingKind;
  size: number;
  thread: number;
  amplitude: number;
}[];

/** 视口足够窄或矮时，照片吊坠减到五枚、树枝也画得疏一些。 */
export function isCompactFinale(width: number, height: number): boolean {
  return width < 760 || height < 560;
}

/**
 * 树顶留白、主干落在下缘附近；16:9 时由高度决定大小，
 * 竖屏时由宽度决定大小，再把树放在标题与操作区之间。
 */
export function fitFinaleFrame(width: number, height: number, compact: boolean): FinaleFrame {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const topPad = h * (compact ? 0.085 : 0.045);
  const bottom = h * (compact ? 1.035 : 1.035);
  const scale = Math.min(
    (bottom - topPad) / FINALE_STAGE.height,
    (w * (compact ? 0.95 : 0.94)) / FINALE_STAGE.width
  );
  const stageWidth = FINALE_STAGE.width * scale;
  const stageHeight = FINALE_STAGE.height * scale;
  const x = (w - stageWidth) / 2;
  const heightLimited = topPad + stageHeight <= bottom + 0.5;
  const y = heightLimited ? topPad : Math.max(topPad, (h - stageHeight) * 0.24);
  return { x, y, scale, width: stageWidth, height: stageHeight };
}

function locketBaseSize(width: number, height: number, compact: boolean): number {
  if (compact) return Math.max(36, Math.min(50, Math.min(width * 0.108, height * 0.06)));
  return Math.max(46, Math.min(64, Math.min(width * 0.038, height * 0.06)));
}

function locketDimensions(
  shape: FinaleLocketShape,
  base: number
): { width: number; height: number } {
  switch (shape) {
    case 'square':
      return { width: round2(base * 0.94), height: round2(base * 0.94) };
    case 'arch':
      return { width: round2(base * 0.9), height: round2(base * 1.14) };
    case 'oval':
      return { width: round2(base * 0.82), height: round2(base * 1.08) };
    case 'stamp':
      return { width: round2(base * 0.96), height: round2(base * 1.08) };
    case 'circle':
    default:
      return { width: round2(base), height: round2(base) };
  }
}

/** 从已选照片中均匀挑出上树的几张，桶内位置由种子决定。 */
export function pickOrnamentPhotoIndexes(
  photoCount: number,
  limit: number,
  seed: number
): number[] {
  const total = Math.max(0, Math.floor(photoCount));
  const cap = Math.max(0, Math.floor(limit));
  if (total === 0 || cap === 0) return [];
  if (total <= cap) return Array.from({ length: total }, (_, index) => index);

  const rng = mulberry32(hashSeed(seed ^ LOCKET_SALT));
  return Array.from({ length: cap }, (_, index) => {
    const start = Math.floor((index * total) / cap);
    const end = Math.max(start + 1, Math.floor(((index + 1) * total) / cap));
    return start + Math.floor(rng() * (end - start));
  });
}

function planPhotoAnchors(
  seed: number,
  frame: FinaleFrame,
  width: number,
  height: number,
  compact: boolean,
  photoCount: number
): FinalePhotoAnchor[] {
  const slots = compact ? COMPACT_ANCHORS : WIDE_ANCHORS;
  const limit = compact ? TREE_FINALE.compactOrnaments : TREE_FINALE.ornaments;
  const chosen = pickOrnamentPhotoIndexes(photoCount, limit, seed);
  if (!chosen.length) return [];

  const rng = mulberry32(hashSeed(seed ^ (LOCKET_SALT + 0x51)));
  const shapeRng = mulberry32(hashSeed(seed ^ SHAPE_SALT));
  const shapes = shuffle(shapeRng, compact ? COMPACT_SHAPES : WIDE_SHAPES);
  const base = locketBaseSize(width, height, compact);
  const tones: FinaleLocketTone[] = ['antique', 'sage', 'antique', 'berry', 'sage'];

  return chosen.map((photoIndex, index) => {
    const slot = slots[Math.min(index, slots.length - 1)];
    const spread = compact ? 5 : 11;
    const dx = (rng() - 0.5) * 2 * spread;
    const dy = (rng() - 0.5) * 2 * (spread * 0.8);
    const designX = slot.x + dx;
    const designY = slot.y + dy;
    const progress = Math.min(1, Math.max(0, (designY - 260) / 760));
    const shape = shapes[index % shapes.length];
    const size = locketDimensions(shape, base);
    return {
      photoIndex,
      x: round2(frame.x + designX * frame.scale),
      y: round2(frame.y + designY * frame.scale),
      width: size.width,
      height: size.height,
      tilt: round2((rng() - 0.5) * 7),
      delay: round2(0.55 + progress * 1.0 + index * 0.035),
      tone: tones[index % tones.length],
      shape
    };
  });
}

function planLights(seed: number, compact: boolean): FinaleLight[] {
  const rng = mulberry32(hashSeed(seed ^ LIGHT_SALT));
  const lights: FinaleLight[] = [];
  const tones: FinaleLightTone[] = ['amber', 'amber', 'amber', 'gold', 'ivory', 'amber', 'rose'];
  const { centerX, topY, bottomY, halfWidth, tiers } = FINALE_TREE;

  for (let tier = 0; tier < tiers; tier++) {
    const t = tier / (tiers - 1);
    const y = topY + 22 + Math.pow(t, 1.08) * (bottomY - topY - 60);
    const reach = 42 + Math.pow(t, 0.86) * halfWidth;
    const count = compact ? 1 + (tier > 4 ? 1 : 0) : 3 + Math.floor(t * 3.1 + rng() * 0.9);
    let side = rng() > 0.5 ? 1 : -1;
    for (let j = 0; j < count; j++) {
      const s = 0.22 + rng() * 0.7;
      const x = centerX + side * reach * s + (rng() - 0.5) * 16;
      const droop = (bottomY - topY) * 0.019 * s * s;
      lights.push({
        x: round2(x),
        y: round2(y + droop + (rng() - 0.5) * 15),
        size: round2(2.35 + rng() * 1.65),
        phase: round2(rng() * TAU),
        speed: round2(0.42 + rng() * 1.15),
        twinkle: rng() > 0.42 ? round2(0.35 + rng() * 0.65) : 0,
        tone: tones[Math.floor(rng() * tones.length)]
      });
      side = -side;
    }
  }
  return lights;
}

function planWishTags(seed: number, frame: FinaleFrame, compact: boolean): FinaleWishTag[] {
  // 手机屏幕留给树与角上操作，不把祝愿小签挤成一团；桌面宽屏才把它们挂进枝叶间
  if (compact) return [];
  const rng = mulberry32(hashSeed(seed ^ WISH_SALT));
  const words = shuffle(rng, WISH_WORDS).slice(0, WISH_SLOTS.length);
  const width = Math.max(27, Math.min(34, frame.scale * 35));
  const height = width * 1.72;
  const tones: FinaleLocketTone[] = ['antique', 'sage', 'antique', 'berry'];

  return WISH_SLOTS.map((slot, index) => {
    const designX = slot.x + (rng() - 0.5) * 14;
    const designY = slot.y + (rng() - 0.5) * 12;
    return {
      text: words[index],
      x: round2(frame.x + designX * frame.scale),
      y: round2(frame.y + designY * frame.scale),
      width: round2(width),
      height: round2(height),
      tilt: round2((rng() - 0.5) * 11),
      delay: round2(0.75 + index * 0.09),
      tone: tones[index % tones.length]
    };
  });
}

function planHangingOrnaments(seed: number, compact: boolean): FinaleHangingOrnament[] {
  const rng = mulberry32(hashSeed(seed ^ HANGING_SALT));
  const heroSlots = compact ? HANGING_HERO_SLOTS.slice(0, 10) : HANGING_HERO_SLOTS;
  const fillerSlots = compact ? HANGING_FILLER_SLOTS.slice(0, 2) : HANGING_FILLER_SLOTS;
  const slots = [...heroSlots, ...fillerSlots];
  const tones = shuffle(rng, [
    'gold',
    'gold',
    'gold',
    'gold',
    'gold',
    'gold',
    'berry',
    'berry',
    'berry',
    'berry',
    'sage',
    'sage',
    'sage',
    'sage',
    'sage',
    'sage',
    'ivory',
    'ivory',
    'ivory',
    'ivory',
    'gold',
    'berry',
    'sage',
    'ivory'
  ] as const satisfies readonly FinaleHangingTone[]);
  const widthFactor = compact ? 1.48 : 1.28;
  const lengthFactor = compact ? 1.22 : 1.12;

  return slots.map((slot, index) => ({
    x: round2(slot.x + (rng() - 0.5) * 6),
    y: round2(slot.y + (rng() - 0.5) * 5),
    thread: round2(slot.thread * lengthFactor + (rng() - 0.5) * 4),
    size: round2(slot.size * widthFactor),
    kind: slot.kind,
    tone: tones[index],
    amplitude: round2(slot.amplitude * (1 + rng() * 0.12)),
    speed: round2(0.88 + rng() * 0.5),
    phase: round2(rng() * TAU),
    pattern: Math.floor(rng() * 3)
  }));
}

/** 种子 + 视口 → 树的落位、顶星、相册吊坠和树灯。 */
export function planFinaleScene(
  seed: number,
  width: number,
  height: number,
  photoCount: number
): FinaleScenePlan {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const compact = isCompactFinale(w, h);
  const frame = fitFinaleFrame(w, h, compact);
  const star: FinaleStar = {
    x: round2(frame.x + FINALE_STAR.x * frame.scale),
    y: round2(frame.y + FINALE_STAR.y * frame.scale),
    radius: round2(FINALE_STAR.radius * frame.scale)
  };
  return {
    width: w,
    height: h,
    compact,
    seed,
    frame,
    star,
    photoAnchors: planPhotoAnchors(seed, frame, w, h, compact, photoCount),
    wishTags: planWishTags(seed, frame, compact),
    hangingOrnaments: planHangingOrnaments(seed, compact),
    lights: planLights(seed, compact)
  };
}
