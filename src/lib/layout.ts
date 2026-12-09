import { CONFIG } from '../config';
import type { FramePlacement, TreeBox } from '../types';

export interface LayoutInput {
  count: number;
  W: number;
  H: number;
  headBottom: number;
  footTop: number;
  box: TreeBox;
  rng: () => number;
}

interface Rect {
  l: number;
  t: number;
  r: number;
  b: number;
}

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const rnd = (rng: () => number, a: number, b: number): number => a + rng() * (b - a);

function rectOf(x: number, y: number, size: number): Rect {
  return { l: x, t: y, r: x + size, b: y + size };
}

function overlaps(a: Rect, b: Rect, gap: number): boolean {
  return !(a.r + gap < b.l || a.l > b.r + gap || a.b + gap < b.t || a.t > b.b + gap);
}

function hitTree(rect: Rect, box: TreeBox, gap: number): boolean {
  return (
    rect.r > box.left - gap &&
    rect.l < box.right + gap &&
    rect.b > box.top - gap &&
    rect.t < box.bottom + gap
  );
}

function decorate(rng: () => number, index: number, x: number, y: number, size: number): FramePlacement {
  return {
    x: Math.round(x),
    y: Math.round(y),
    size,
    rot: Number(rnd(rng, -7, 7).toFixed(1)),
    fx: Math.round(rnd(rng, -1, 1) * 130),
    fy: Math.round(rnd(rng, -1, 1) * 130),
    bob: Number(-rnd(rng, 0, 9).toFixed(2)),
    delay: Number((index * CONFIG.frameStep).toFixed(2))
  };
}

export function computeFrameSize(input: Pick<LayoutInput, 'count' | 'W' | 'H' | 'rng'>): number {
  const { count, W, H, rng } = input;
  const scatter = count <= 6;
  const minS = scatter ? (W < 640 ? 46 : 58) : W < 640 ? 26 : 38;
  const maxS = scatter ? 124 : 104;
  const ratio = scatter
    ? rnd(rng, 0.085, 0.125)
    : count >= 16
      ? rnd(rng, 0.042, 0.062)
      : rnd(rng, 0.05, 0.075);
  return Math.round(clamp(Math.min(W, H) * ratio, minS, maxS));
}

/** ≤6 个相框：左右两列随机散点，带碰撞规避 */
export function placeScatter(input: LayoutInput & { size: number }): FramePlacement[] {
  const { count, W, headBottom, footTop, size, box, rng } = input;
  const placed: Rect[] = [];
  const safeL = box.left - 12;
  const safeR = box.right + 12;
  const safeTop = box.top - 8;
  const safeBottom = box.bottom + 8;

  const clash = (rect: Rect, gap: number): boolean => placed.some((p) => overlaps(rect, p, gap));

  const sides: number[] = [];
  for (let i = 0; i < count; i++) sides.push(i % 2 === 0 ? -1 : 1);
  for (let k = sides.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    const tmp = sides[k];
    sides[k] = sides[j];
    sides[j] = tmp;
  }

  const total: Record<number, number> = { [-1]: 0, [1]: 0 };
  const used: Record<number, number> = { [-1]: 0, [1]: 0 };
  sides.forEach((s) => {
    total[s] += 1;
  });

  const result: FramePlacement[] = [];
  for (let idx = 0; idx < count; idx++) {
    const side = sides[idx];
    const frac = total[side] <= 1 ? 0.5 : used[side] / (total[side] - 1);
    used[side] += 1;

    const yLo = Math.max(headBottom, safeTop - size * 0.18);
    let yHi = Math.min(footTop, safeBottom + size * 0.18) - size;
    if (yHi < yLo) yHi = yLo + 1;

    let best: { x: number; y: number } | null = null;
    for (let n = 0; n < 240 && !best; n++) {
      const x =
        side < 0
          ? rnd(rng, 12, Math.max(12, safeL - size - 10))
          : rnd(rng, Math.min(W - size - 12, safeR + 10), W - size - 12);
      if (!Number.isFinite(x) || x < 8) continue;
      const y = yLo + (yHi - yLo) * clamp(frac + rnd(rng, -0.18, 0.18), 0, 1);
      if (clash(rectOf(x, y, size), 20)) continue;
      best = { x, y };
    }
    for (let n = 0; n < 240 && !best; n++) {
      const x = rnd(rng, 10, Math.max(10, W - size - 10));
      const y = rnd(rng, headBottom, Math.max(headBottom + 8, footTop - size));
      const rect = rectOf(x, y, size);
      if (rect.r > safeL && rect.l < safeR && rect.b > safeTop && rect.t < safeBottom) continue;
      if (clash(rect, 20)) continue;
      best = { x, y };
    }
    if (!best) {
      const cols = Math.max(1, Math.floor(W / (size + 16)));
      best = {
        x: Math.min(W - size - 8, 10 + (idx % cols) * (size + 16)),
        y: Math.min(footTop - size, headBottom + Math.floor(idx / cols) * (size + 18))
      };
    }

    placed.push(rectOf(best.x, best.y, size));
    result.push(decorate(rng, idx, best.x, best.y, size));
  }
  return result;
}

/** >6 个相框：按黄金角沿椭圆环绕树体分布 */
export function placeRing(input: LayoutInput & { size: number }): FramePlacement[] {
  const { count, W, H, headBottom, footTop, size, box, rng } = input;
  const cx = (box.left + box.right) / 2;
  const cy = (box.top + box.bottom) / 2;
  const treeW = box.right - box.left;
  const gap = Math.max(10, size * 0.32);
  const minY = Math.max(8, headBottom);
  const maxY = Math.max(minY + 8, footTop - size);

  let rxOut = Math.max(treeW * 0.5 + size * 1.25, W * 0.26);
  let ryOut = Math.max(H * 0.3, size * 3.2);
  rxOut = Math.min(rxOut, W * 0.5 - size * 0.5 - 14);
  ryOut = Math.min(ryOut, H * 0.5 - size * 0.5 - 14);

  const rxIn = Math.max(treeW * 0.5 + size * 0.7, rxOut * 0.62);
  const ryIn = Math.max(ryOut * 0.58, size * 2.4);

  const GOLD = Math.PI * (3 - Math.sqrt(5));
  const placed: Rect[] = [];
  const result: FramePlacement[] = [];

  for (let i = 0; i < count; i++) {
    const inner = i % 2 === 0;
    const rx = inner ? rxIn : rxOut;
    const ry = inner ? ryIn : ryOut;
    let best: Rect | null = null;

    for (let a = 0; a < 160 && !best; a++) {
      const ang = (i + a * 0.23) * GOLD;
      const k = 1 + (a % 7) * 0.035;
      const x = clamp(cx + Math.cos(ang) * rx * k - size / 2, 10, Math.max(10, W - size - 10));
      const y = clamp(cy + Math.sin(ang) * ry * k - size / 2, minY, maxY);
      const rect = rectOf(x, y, size);
      if (hitTree(rect, box, gap)) continue;
      if (placed.some((p) => overlaps(rect, p, gap))) continue;
      best = rect;
    }

    if (!best) {
      const leftSide = i % 2 === 0;
      const x2 = leftSide
        ? Math.max(8, box.left - size - gap)
        : Math.min(W - size - 8, box.right + gap);
      const perCol = Math.max(1, Math.ceil(count / 2));
      const slot = Math.floor(i / 2);
      const t = perCol <= 1 ? 0.5 : slot / (perCol - 1);
      const y2 = minY + t * (maxY - minY);
      best = rectOf(clamp(x2, 8, W - size - 8), clamp(y2, minY, maxY), size);
    }

    placed.push(best);
    result.push(decorate(rng, i, best.l, best.t, size));
  }
  return result;
}

export function layoutFrames(input: LayoutInput): FramePlacement[] {
  const { count } = input;
  if (count <= 0) return [];
  const size = computeFrameSize(input);
  return count <= 6 ? placeScatter({ ...input, size }) : placeRing({ ...input, size });
}
