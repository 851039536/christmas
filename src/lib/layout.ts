import type {
  AnimPreset,
  FrameCaption,
  FrameFilter,
  FrameFinish,
  FramePlacement,
  FrameReveal,
  FrameShadow,
  FrameShape,
  FrameTape,
  LayoutVariant,
  SceneBox
} from '../types';
import { clamp, rnd, roundTo } from './math';
import { pick } from './random';

export interface LayoutInput {
  count: number;
  variant: LayoutVariant;
  W: number;
  H: number;
  headBottom: number;
  footTop: number;
  box: SceneBox;
  anim: AnimPreset;
  /** 位置搜索用的随机流（会按落点尝试次数消耗，故与风格流分开） */
  rng: () => number;
  /** 风格装饰用的随机流；缺省时退回 rng（测试里常用） */
  styleRng?: () => number;
  /** 移动端把照片收到页眉下方，给底部祝词留出空间 */
  preferTop?: boolean;
  /** 移动端使用更小的照片 */
  compact?: boolean;
  /** 宽屏（≥1024px）放大照片，填满主景两翼 */
  wide?: boolean;
}

/** DOMRect → SceneBox：背景画布与照片布局共用 */
export function boxOf(rect: DOMRect): SceneBox {
  return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
}

interface Rect {
  l: number;
  t: number;
  r: number;
  b: number;
}

interface Context {
  W: number;
  H: number;
  top: number;
  bottom: number;
  box: SceneBox;
  gap: number;
  size: number;
  placed: Rect[];
  rng: () => number;
}

function rectOf(x: number, y: number, size: number): Rect {
  return { l: x, t: y, r: x + size, b: y + size };
}

function overlaps(a: Rect, b: Rect, gap: number): boolean {
  return !(a.r + gap <= b.l || a.l >= b.r + gap || a.b + gap <= b.t || a.t >= b.b + gap);
}

function hitsScene(rect: Rect, box: SceneBox, gap: number): boolean {
  return (
    rect.r > box.left - gap &&
    rect.l < box.right + gap &&
    rect.b > box.top - gap &&
    rect.t < box.bottom + gap
  );
}

function inBounds(rect: Rect, ctx: Context): boolean {
  return rect.l >= 10 && rect.t >= ctx.top && rect.r <= ctx.W - 10 && rect.b <= ctx.bottom;
}

function valid(rect: Rect, ctx: Context): boolean {
  if (!inBounds(rect, ctx)) return false;
  if (hitsScene(rect, ctx.box, ctx.gap)) return false;
  return !ctx.placed.some((placed) => overlaps(rect, placed, 14));
}

/** 在偏好位置附近抖动试探，失败后按网格兜底 */
function findSpot(ctx: Context, prefX: number, prefY: number, jitter = 80): Rect | null {
  const minX = 10;
  const maxX = Math.max(minX, ctx.W - ctx.size - 10);
  const minY = ctx.top;
  const maxY = Math.max(minY, ctx.bottom - ctx.size);
  const x0 = clamp(prefX, minX, maxX);
  const y0 = clamp(prefY, minY, maxY);

  if (valid(rectOf(x0, y0, ctx.size), ctx)) return rectOf(x0, y0, ctx.size);

  for (let n = 1; n <= 140; n++) {
    const x = clamp(x0 + rnd(ctx.rng, -jitter, jitter), minX, maxX);
    const y = clamp(y0 + rnd(ctx.rng, -jitter, jitter), minY, maxY);
    const rect = rectOf(x, y, ctx.size);
    if (valid(rect, ctx)) return rect;
  }

  const step = Math.max(12, Math.floor(ctx.size * 0.45));
  for (let y = minY; y <= maxY; y += step) {
    for (let x = minX; x <= maxX; x += step) {
      const rect = rectOf(x, y, ctx.size);
      if (valid(rect, ctx)) return rect;
    }
  }
  return null;
}

/** 极端窄屏兜底：允许压到主景，但仍避开页眉页脚与已放置照片 */
function findLoose(ctx: Context, prefX: number, prefY: number): Rect | null {
  const minX = 10;
  const maxX = Math.max(minX, ctx.W - ctx.size - 10);
  const minY = ctx.top;
  const maxY = Math.max(minY, ctx.bottom - ctx.size);
  const x0 = clamp(prefX, minX, maxX);
  const y0 = clamp(prefY, minY, maxY);

  for (let radius = 0; radius <= 260; radius += 30) {
    for (let angle = 0; angle < 8; angle++) {
      const x = clamp(x0 + Math.cos((angle * Math.PI) / 4) * radius, minX, maxX);
      const y = clamp(y0 + Math.sin((angle * Math.PI) / 4) * radius, minY, maxY);
      const rect = rectOf(x, y, ctx.size);
      if (inBounds(rect, ctx) && !ctx.placed.some((placed) => overlaps(rect, placed, 12))) {
        return rect;
      }
    }
  }
  return rectOf(x0, y0, ctx.size);
}

function computeSize(count: number, W: number, H: number, compact = false, wide = false): number {
  const mobile = W < 640;
  const base = Math.min(W, H);
  const cap = compact ? 100 : Number.POSITIVE_INFINITY;
  if (wide && !compact) {
    if (count <= 1) return Math.round(clamp(base * 0.3, 220, 340));
    if (count === 2) return Math.round(clamp(base * 0.22, 170, 250));
    return Math.round(clamp(base * 0.17, 130, 190));
  }
  if (count <= 1) {
    return Math.round(Math.min(cap, mobile ? clamp(W * 0.36, 120, 160) : clamp(base * 0.22, 170, 280)));
  }
  if (count === 2) {
    return Math.round(Math.min(cap, mobile ? clamp(W * 0.28, 88, 130) : clamp(base * 0.15, 120, 200)));
  }
  return Math.round(Math.min(cap, mobile ? clamp(W * 0.22, 72, 105) : clamp(base * 0.12, 96, 160)));
}

/**
 * 外框形状：每个布局模板有自己的候选池（重复项即权重），
 * 所以既有模板的调性，又能每天每张各不相同。
 */
const SHAPES_BY_LAYOUT: Record<LayoutVariant, FrameShape[]> = {
  'hero-left': ['rounded', 'rounded', 'arch', 'polaroid', 'stamp', 'film'],
  'hero-right': ['rounded', 'rounded', 'arch', 'polaroid', 'stamp', 'film'],
  scatter: ['circle', 'rounded', 'arch', 'oval', 'stamp', 'film', 'polaroid'],
  'duo-split': ['rounded', 'arch', 'oval', 'polaroid', 'stamp'],
  'duo-stack': ['rounded', 'arch', 'oval', 'polaroid', 'stamp'],
  'triptych-arc': ['circle', 'circle', 'arch', 'oval', 'stamp'],
  filmstrip: ['film', 'polaroid', 'polaroid', 'stamp', 'rounded', 'arch']
};

const FINISHES: FrameFinish[] = ['plain', 'plain', 'plain', 'gilt', 'double', 'dashed'];
const STAMP_FINISHES: FrameFinish[] = ['plain', 'dashed', 'dashed'];
const TAPES: FrameTape[] = ['none', 'none', 'top', 'corner'];
const FILTERS: FrameFilter[] = ['none', 'none', 'warm', 'cool', 'mono', 'fade'];
const REVEALS: FrameReveal[] = ['drift', 'drift', 'zoom', 'spin', 'flip', 'drop'];
const CAPTIONS: FrameCaption[] = ['index', 'index', 'none', 'wide'];
const SHADOWS: FrameShadow[] = ['soft', 'soft', 'lift', 'deep'];

function enterVector(anim: AnimPreset, rng: () => number): { fx: number; fy: number } {
  const d = rnd(rng, 90, 150);
  switch (anim.enter) {
    case 'left':
      return { fx: -d, fy: rnd(rng, -24, 24) };
    case 'right':
      return { fx: d, fy: rnd(rng, -24, 24) };
    case 'up':
      return { fx: rnd(rng, -24, 24), fy: -d };
    case 'down':
      return { fx: rnd(rng, -24, 24), fy: d };
    default:
      return { fx: 0, fy: 0 };
  }
}

function decorate(
  rect: Rect,
  index: number,
  variant: LayoutVariant,
  anim: AnimPreset,
  rng: () => number
): FramePlacement {
  const shape = pick(rng, SHAPES_BY_LAYOUT[variant] ?? SHAPES_BY_LAYOUT.scatter);
  const reveal = pick(rng, REVEALS);
  // 只有位移入场需要方向向量，其余方式由关键帧自己完成
  const vector = reveal === 'drift' ? enterVector(anim, rng) : { fx: 0, fy: 0 };

  return {
    x: Math.round(rect.l),
    y: Math.round(rect.t),
    size: Math.round(rect.r - rect.l),
    rot: roundTo(rnd(rng, -anim.tilt, anim.tilt), 1),
    fx: Math.round(vector.fx),
    fy: Math.round(vector.fy),
    bob: roundTo(-rnd(rng, 0, anim.floatDur), 2),
    delay: roundTo(index * anim.stagger, 2),
    shape,
    // 胶片自带深色框、邮票天生适合虚线，这两类不走通用描边
    finish:
      shape === 'film'
        ? 'plain'
        : shape === 'stamp'
          ? pick(rng, STAMP_FINISHES)
          : pick(rng, FINISHES),
    // 胶片自带深色框，不做通用描边；椭圆顶部收进方框内，贴胶带会悬空
    tape: shape === 'film' || shape === 'oval' ? 'none' : pick(rng, TAPES),
    filter: pick(rng, FILTERS),
    reveal,
    caption: pick(rng, CAPTIONS),
    shadow: pick(rng, SHADOWS)
  };
}

export function layoutPhotos(input: LayoutInput): FramePlacement[] {
  const { count, variant, W, H, headBottom, footTop, box, anim, rng, preferTop, compact, wide } = input;
  // 风格用独立随机流：位置搜索按落点尝试次数消耗 rng，若与装饰共用，窗口一 resize 风格就会变
  const styleRng = input.styleRng ?? rng;
  if (count <= 0) return [];

  const size = computeSize(count, W, H, compact, wide);
  const gap = Math.max(14, Math.round(size * 0.18));
  const top = Math.max(8, headBottom);
  const bottom = Math.max(top + size + 8, footTop);
  const ctx: Context = { W, H, top, bottom, box, gap, size, placed: [], rng };

  const leftW = box.left - gap - 10;
  const rightW = W - box.right - gap - 10;
  const canLeft = leftW >= size + 4;
  const canRight = rightW >= size + 4;
  const sole: 'left' | 'right' | null = canLeft ? 'left' : canRight ? 'right' : null;

  const sideX = (side: 'left' | 'right'): number => {
    if (side === 'left') return 10 + Math.max(0, (leftW - size) / 2);
    return box.right + gap + Math.max(0, (rightW - size) / 2);
  };
  const centerY = clamp((top + bottom - size) / 2, top, Math.max(top, bottom - size));
  const rowY = preferTop
    ? top
    : clamp(bottom - size - 8, top, Math.max(top, bottom - size));
  const rowX = (index: number, total: number): number => {
    const gapX = 14;
    const totalW = total * size + (total - 1) * gapX;
    return clamp((W - totalW) / 2 + index * (size + gapX), 10, Math.max(10, W - size - 10));
  };

  const rects: Rect[] = [];
  for (let index = 0; index < count; index++) {
    let prefX: number;
    let prefY: number;
    let jitter: number;

    if (variant === 'scatter') {
      if (preferTop) {
        prefX = rowX(index, count);
        prefY = top;
        jitter = 18;
      } else {
        prefX = rnd(rng, 10, Math.max(10, W - size - 10));
        prefY = rnd(rng, top, Math.max(top, bottom - size));
        jitter = 220;
      }
    } else if (count === 1) {
      const side =
        variant === 'hero-right'
          ? canRight
            ? 'right'
            : canLeft
              ? 'left'
              : null
          : canLeft
            ? 'left'
            : canRight
              ? 'right'
              : null;
      if (side) {
        prefX = sideX(side);
        prefY = centerY;
        jitter = 60;
      } else {
        prefX = rowX(0, 1);
        prefY = rowY;
        jitter = 40;
      }
    } else if (count === 2) {
      if (variant === 'duo-split' && canLeft && canRight) {
        prefX = sideX(index === 0 ? 'left' : 'right');
        prefY = centerY + (index === 0 ? -size * 0.22 : size * 0.22);
        jitter = 50;
      } else if (sole) {
        prefX = sideX(sole);
        prefY = top + (bottom - top) * (index === 0 ? 0.32 : 0.7);
        jitter = 40;
      } else {
        prefX = rowX(index, 2);
        prefY = rowY;
        jitter = 30;
      }
    } else {
      if (variant === 'filmstrip' && sole) {
        prefX = sideX(sole);
        prefY = top + (bottom - top) * (0.16 + index * 0.33);
        jitter = 30;
      } else if (variant === 'triptych-arc' && canLeft && canRight) {
        if (index === 1) {
          prefX = sideX('right');
          prefY = top + (bottom - top) * 0.5;
        } else {
          prefX = sideX('left');
          prefY = top + (bottom - top) * (index === 0 ? 0.28 : 0.74);
        }
        jitter = 40;
      } else if (variant === 'triptych-arc' && sole) {
        prefX = sideX(sole);
        prefY = top + (bottom - top) * (0.2 + index * 0.3);
        jitter = 35;
      } else if (sole && variant !== 'triptych-arc') {
        prefX = sideX(sole);
        prefY = top + (bottom - top) * (0.16 + index * 0.33);
        jitter = 30;
      } else {
        prefX = rowX(index, 3);
        prefY = rowY;
        jitter = 30;
      }
    }

    const rect =
      findSpot(ctx, prefX, prefY, jitter) ??
      findLoose(ctx, prefX, prefY) ??
      rectOf(
        clamp(prefX, 10, Math.max(10, W - size - 10)),
        clamp(prefY, top, Math.max(top, bottom - size)),
        size
      );
    ctx.placed.push(rect);
    rects.push(rect);
  }

  return rects.map((rect, index) => decorate(rect, index, variant, anim, styleRng));
}
