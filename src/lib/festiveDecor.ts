import { hashSeed, mulberry32 } from './random';

/**
 * 冬季故事页桌面边缘装饰的纯几何：两侧垂藤松枝与底部横向松枝灯串。
 * 只输出路径与坐标，位置 / 长度 / 挂饰由日期种子决定，同日稳定、隔日微变；
 * 渲染与动画交给 FestiveEdges 与 festive.css。
 */

export interface EdgeNeedle {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface EdgeBulb {
  x: number;
  y: number;
  /** 闪烁相位延迟（秒，负值从中段开始） */
  delay: number;
}

export type EdgeMotifKind = 'snow' | 'spark' | 'star';
export type EdgeMotifTone = 'gold' | 'pine';

export interface EdgeMotif {
  x: number;
  y: number;
  size: number;
  rotate: number;
  kind: EdgeMotifKind;
  tone: EdgeMotifTone;
  delay: number;
  /** 从 (x, y) 向下垂挂的细线长度（px）；0 表示不挂线 */
  hang: number;
}

export interface EdgeVine {
  stem: string;
  needles: EdgeNeedle[];
  bulbs: EdgeBulb[];
  motifs: EdgeMotif[];
}

export interface EdgeSwag {
  stems: string[];
  needles: EdgeNeedle[];
  bulbs: EdgeBulb[];
  motifs: EdgeMotif[];
}

/** 两侧垂藤的 SVG 局部坐标（宽 100、高 640，CSS 按视口缩放） */
export const VINE_VIEW = { width: 100, height: 640 } as const;
/** 底部松枝横带的 SVG 局部坐标（宽 900、高 56，CSS 按视口缩放） */
export const SWAG_VIEW = { width: 900, height: 56 } as const;

const VINE_SALT = 0x51a7e1;
const SWAG_SALT = 0x3f00d5;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));
const round1 = (value: number): number => Math.round(value * 10) / 10;
const round2 = (value: number): number => Math.round(value * 100) / 100;

interface CubicSeg {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  x3: number;
  y3: number;
}

interface CubicPoint {
  x: number;
  y: number;
  /** 单位切向 */
  tx: number;
  ty: number;
}

function cubicAt(seg: CubicSeg, t: number): CubicPoint {
  const u = 1 - t;
  const x =
    u * u * u * seg.x0 + 3 * u * u * t * seg.x1 + 3 * u * t * t * seg.x2 + t * t * t * seg.x3;
  const y =
    u * u * u * seg.y0 + 3 * u * u * t * seg.y1 + 3 * u * t * t * seg.y2 + t * t * t * seg.y3;
  const tx =
    3 * u * u * (seg.x1 - seg.x0) + 6 * u * t * (seg.x2 - seg.x1) + 3 * t * t * (seg.x3 - seg.x2);
  const ty =
    3 * u * u * (seg.y1 - seg.y0) + 6 * u * t * (seg.y2 - seg.y1) + 3 * t * t * (seg.y3 - seg.y2);
  const len = Math.hypot(tx, ty) || 1;
  return { x, y, tx: tx / len, ty: ty / len };
}

function segPath(seg: CubicSeg): string {
  return `M${seg.x0} ${seg.y0}C${seg.x1} ${seg.y1} ${seg.x2} ${seg.y2} ${seg.x3} ${seg.y3}`;
}

function acrossCurve(segs: readonly CubicSeg[], u: number): CubicPoint {
  const scaled = clamp(u, 0, 1) * segs.length;
  const index = Math.min(segs.length - 1, Math.floor(scaled));
  return cubicAt(segs[index], clamp(scaled - index, 0, 1));
}

/**
 * 两侧垂藤：从页眉松枝下方顺着侧边向下垂落的一条波浪形松枝，
 * 两侧对称复用（右侧由 CSS 镜像），带细松针、暖灯与三枚小挂饰。
 */
export function buildVine(seed: number): EdgeVine {
  const rng = mulberry32(hashSeed(seed ^ VINE_SALT));
  const amp = 10 + rng() * 5;
  const phase = rng() * 1.4;
  const xAt = (t: number): number => 50 + Math.sin(t * Math.PI * 2.6 + phase) * amp;
  const yAt = (t: number): number => -18 + t * 676;
  const slopeAt = (t: number): number => {
    const lo = Math.max(0, t - 0.01);
    const hi = Math.min(1, t + 0.01);
    return (xAt(hi) - xAt(lo)) / ((hi - lo) * 676);
  };

  const parts: string[] = [];
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    parts.push(`${i === 0 ? 'M' : 'L'}${round1(xAt(t))} ${round1(yAt(t))}`);
  }

  const needles: EdgeNeedle[] = [];
  const bulbs: EdgeBulb[] = [];
  const steps = 28;
  for (let i = 1; i <= steps; i++) {
    const t = 0.05 + (i / (steps + 1)) * 0.9;
    const x = xAt(t);
    const y = yAt(t);
    const slope = slopeAt(t);
    const len0 = Math.hypot(slope, 1) || 1;
    const nx = -1 / len0;
    const ny = slope / len0;
    for (const side of [-1, 1]) {
      const len = 12 + rng() * 9;
      needles.push({
        x1: round1(x),
        y1: round1(y),
        x2: round1(clamp(x + nx * side * len, 5, VINE_VIEW.width - 5)),
        y2: round1(clamp(y + ny * side * len + (rng() - 0.4) * 6, 4, VINE_VIEW.height - 4))
      });
    }
    if (i % 5 === 2) {
      bulbs.push({
        x: round1(clamp(x + (i % 2 === 0 ? 5 : -5), 8, VINE_VIEW.width - 8)),
        y: round1(clamp(y + 4, 8, VINE_VIEW.height - 8)),
        delay: -round2(rng() * 3)
      });
    }
  }

  const kinds: EdgeMotifKind[] = ['star', 'snow', 'spark'];
  const motifs: EdgeMotif[] = kinds.map((kind, index) => {
    const t = 0.2 + index * 0.3;
    return {
      x: round1(clamp(xAt(t) + (index % 2 === 0 ? -5 : 6), 10, VINE_VIEW.width - 10)),
      y: round1(yAt(t)),
      size: round1(kind === 'spark' ? 10 + rng() * 2 : 11 + rng() * 3),
      rotate: round1((rng() - 0.5) * 36),
      kind,
      tone: index === 1 ? 'pine' : 'gold',
      delay: -round2(rng() * 3.6),
      hang: 0
    };
  });

  return { stem: parts.join(''), needles, bulbs, motifs };
}

/**
 * 底部横带：横跨两角雪堆之间的两股松枝，主枝向下垂弧、内枝略短，
 * 沿枝长出松针与暖灯，并在三处垂下小挂饰。
 * 整体压得很扁（宽高比约 16:1），落在页脚文字行之下，不压导航链接。
 */
export function buildSwag(seed: number): EdgeSwag {
  const rng = mulberry32(hashSeed(seed ^ SWAG_SALT));
  const main: CubicSeg[] = [
    { x0: 0, y0: 6, x1: 170, y1: 14, x2: 300, y2: 30, x3: 450, y3: 34 },
    { x0: 450, y0: 34, x1: 600, y1: 30, x2: 730, y2: 14, x3: 900, y3: 6 }
  ];
  const inner: CubicSeg[] = [
    { x0: 84, y0: 6, x1: 220, y1: 16, x2: 336, y2: 26, x3: 450, y3: 28 },
    { x0: 450, y0: 28, x1: 564, y1: 26, x2: 680, y2: 16, x3: 816, y3: 6 }
  ];
  const needles: EdgeNeedle[] = [];
  const bulbs: EdgeBulb[] = [];

  const sample = (
    segs: readonly CubicSeg[],
    perSeg: number,
    minLen: number,
    maxLen: number,
    bulbEvery: number,
    withBulbs: boolean
  ): void => {
    let cursor = 0;
    segs.forEach((seg, segIndex) => {
      for (let i = segIndex === 0 ? 0 : 1; i <= perSeg; i++) {
        const point = cubicAt(seg, i / perSeg);
        const nx = -point.ty;
        const ny = point.tx;
        for (const side of [-1, 1]) {
          const len = minLen + rng() * (maxLen - minLen);
          const drop = side === 1 ? 1.5 + rng() * 2 : -1 + rng() * 2;
          needles.push({
            x1: round1(point.x),
            y1: round1(point.y),
            x2: round1(clamp(point.x + nx * side * len, 4, SWAG_VIEW.width - 4)),
            y2: round1(clamp(point.y + ny * side * len + drop, 1, SWAG_VIEW.height - 2))
          });
        }
        if (withBulbs && cursor % bulbEvery === 2) {
          bulbs.push({
            x: round1(clamp(point.x, 12, SWAG_VIEW.width - 12)),
            y: round1(clamp(point.y + 3, 6, SWAG_VIEW.height - 10)),
            delay: -round2(rng() * 3)
          });
        }
        cursor++;
      }
    });
  };
  sample(main, 16, 6, 11, 4, true);
  sample(inner, 10, 5, 8, 4, false);

  const kinds: EdgeMotifKind[] = ['star', 'snow', 'spark'];
  const tones: EdgeMotifTone[] = ['gold', 'pine', 'gold'];
  const motifs: EdgeMotif[] = kinds.map((kind, index) => {
    const point = acrossCurve(main, 0.22 + index * 0.28);
    return {
      x: round1(clamp(point.x + (index === 1 ? 0 : (rng() - 0.5) * 18), 20, SWAG_VIEW.width - 20)),
      y: round1(point.y),
      size: round1(kind === 'spark' ? 8 + rng() * 2 : 9 + rng() * 3),
      rotate: round1((rng() - 0.5) * 20),
      kind,
      tone: tones[index],
      delay: -round2(rng() * 3.6),
      hang: round1(4 + rng() * 4)
    };
  });

  return {
    stems: [main.map(segPath).join(''), inner.map(segPath).join('')],
    needles,
    bulbs,
    motifs
  };
}
