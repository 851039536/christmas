import { hashSeed, mulberry32, shuffle } from './random';

/**
 * 终章全屏圣诞树的数据与落位（纯函数）：
 * - 照片从整本相册轮转抽取，当天所在日期组优先，最多 limit 张；
 * - 照片槽位围绕 6 层松枝排布，容量 30、最少完整形态 15，
 *   同层照片按枝条宽度均分并留出间距，坐标以 1000×900 的舞台坐标系表示。
 */

export const TREE_STAGE = { width: 1000, height: 900 } as const;

/** 照片卡在舞台坐标系里的视觉高度 / 宽度比（含底部纸边与编号） */
export const TREE_FRAME_RATIO = 1.42;

const TIER_Y = [196, 290, 388, 490, 592, 694] as const;
const TIER_HALF = [70, 135, 200, 260, 320, 370] as const;
/** 每层松枝的挂点高度与半宽，供树体 SVG（灯串弧线）复用 */
export const TREE_TIERS: readonly { y: number; half: number }[] = TIER_Y.map((y, index) => ({
  y,
  half: TIER_HALF[index]
}));
/** 15 张时的完整形态；6 层依次递增，正好 15 张 */
const TIER_MIN = [1, 2, 2, 3, 3, 4] as const;
/** 30 张时的满挂上限 */
const TIER_CAP = [2, 4, 5, 6, 6, 7] as const;

const FULL_COUNT = 15;
const CAPACITY = 30;
const SELECT_SALT = 0x51ed270b;
const LAYOUT_SALT = 0x27d4eb2f;
const LIGHT_SALT = 0x165667b1;

const round1 = (value: number): number => Math.round(value * 10) / 10;
const round2 = (value: number): number => Math.round(value * 100) / 100;

function hashText(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export interface TreePhotoSpot {
  /** 照片卡水平中心（舞台坐标，0–1000） */
  x: number;
  /** 照片卡顶部（含挂绳）在舞台坐标里的 y（0–900） */
  y: number;
  /** 照片卡宽度（舞台坐标），随张数增加而缩小 */
  width: number;
  /** 静态倾角（度） */
  tilt: number;
  /** 挂绳长度（舞台坐标） */
  ribbon: number;
  /** 入场延迟（秒） */
  delay: number;
  /** 所在松枝层，0 为最上层 */
  tier: number;
}

export interface TreeLight {
  x: number;
  y: number;
  /** 灯泡半径（舞台坐标） */
  size: number;
  delay: number;
}

export interface TreeFinalePlan {
  photos: string[];
  spots: TreePhotoSpot[];
  count: number;
  hasPhotos: boolean;
}

/**
 * 从整本相册轮转抽取最多 limit 张照片：
 * 日期分组从当天所在位置开始滚动轮转，组内按种子洗牌；未识别日期的照片最后补齐。
 * 这样每个日期组都有机会出现，又不会让同一天的照片扎堆。
 */
export function selectTreePhotos(
  all: readonly string[],
  byDay: ReadonlyMap<string, readonly string[]>,
  dayKey: string,
  seed: number,
  limit: number
): string[] {
  const max = Math.max(0, Math.floor(limit));
  if (max <= 0) return [];

  const pool: string[] = [];
  const seen = new Set<string>();
  for (const src of all) {
    if (typeof src !== 'string' || !src || seen.has(src)) continue;
    seen.add(src);
    pool.push(src);
  }
  if (!pool.length) return [];

  const keys = [...byDay.keys()].sort();
  const groups: string[][] = [];
  const grouped = new Set<string>();

  // 起始日期：第一个 >= dayKey 的日期组（当天或之后最近的一天）
  let start = keys.findIndex((key) => key >= dayKey);
  if (start < 0) start = 0;
  const orderedKeys = [...keys.slice(start), ...keys.slice(0, start)];

  for (const key of orderedKeys) {
    const items: string[] = [];
    for (const src of byDay.get(key) ?? []) {
      if (!seen.has(src) || grouped.has(src)) continue;
      grouped.add(src);
      items.push(src);
    }
    if (!items.length) continue;
    const rng = mulberry32(hashSeed(seed ^ SELECT_SALT ^ hashText(key)));
    groups.push(shuffle(rng, items));
  }

  const undated = pool.filter((src) => !grouped.has(src));
  if (undated.length) {
    const rng = mulberry32(hashSeed(seed ^ SELECT_SALT ^ 0x9e3779b9));
    groups.push(shuffle(rng, undated));
  }

  const result: string[] = [];
  const cursors = groups.map(() => 0);
  let progressed = true;
  while (result.length < max && progressed) {
    progressed = false;
    for (let i = 0; i < groups.length && result.length < max; i++) {
      const group = groups[i];
      const cursor = cursors[i];
      if (cursor >= group.length) continue;
      result.push(group[cursor]);
      cursors[i] = cursor + 1;
      progressed = true;
    }
  }
  return result;
}

/** 张数 → 每层挂几张。不足 15 按最小形态比例分配，15–30 逐张均衡补到上限。 */
export function allocateTreeTiers(count: number): number[] {
  const n = Math.min(CAPACITY, Math.max(0, Math.floor(count)));
  if (n === 0) return TIER_MIN.map(() => 0);

  if (n >= FULL_COUNT) {
    const counts = [...TIER_MIN];
    let remaining = n - FULL_COUNT;
    while (remaining > 0) {
      let best = -1;
      let bestRatio = Infinity;
      for (let i = 0; i < counts.length; i++) {
        if (counts[i] >= TIER_CAP[i]) continue;
        const ratio = (counts[i] + 1) / TIER_CAP[i];
        if (ratio < bestRatio - 1e-9) {
          bestRatio = ratio;
          best = i;
        }
      }
      if (best < 0) break;
      counts[best] += 1;
      remaining -= 1;
    }
    return counts;
  }

  // 最大余数法按最小形态权重分配，避免上层过挤、下层过空
  const totalMin = TIER_MIN.reduce((sum, value) => sum + value, 0);
  const ideals = TIER_MIN.map((weight) => (n * weight) / totalMin);
  const counts = ideals.map((value) => Math.floor(value));
  let rest = n - counts.reduce((sum, value) => sum + value, 0);
  const order = ideals
    .map((value, index) => ({ index, frac: value - Math.floor(value) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index);
  for (let i = 0; rest > 0 && i < order.length; i++, rest--) {
    counts[order[i].index] += 1;
  }
  return counts;
}

export function treeFrameWidth(count: number): number {
  if (count <= 0) return 0;
  if (count <= FULL_COUNT) return 78;
  const t = Math.min(1, (count - FULL_COUNT) / (CAPACITY - FULL_COUNT));
  return round1(78 - t * 26);
}

/** 张数 + 种子 → 每张照片在树上的位置、大小、倾角、挂绳与入场延迟。 */
export function layoutTreePhotos(count: number, seed: number): TreePhotoSpot[] {
  const n = Math.min(CAPACITY, Math.max(0, Math.floor(count)));
  if (n === 0) return [];

  const counts = allocateTreeTiers(n);
  const width = treeFrameWidth(n);
  const rng = mulberry32(hashSeed(seed ^ LAYOUT_SALT));
  const spots: TreePhotoSpot[] = [];
  let order = 0;

  for (let tier = 0; tier < counts.length; tier++) {
    const k = counts[tier];
    if (!k) continue;
    const half = TIER_HALF[tier];
    const span = Math.max(0, half - width * 0.15);
    const spacing = k > 1 ? (2 * span) / (k - 1) : 0;
    const singleSide = (tier + (seed & 1)) % 2 === 0 ? -1 : 1;

    for (let j = 0; j < k; j++) {
      let offset: number;
      if (k === 1) {
        offset = singleSide * (0.42 + rng() * 0.1) * half;
      } else {
        const base = (j / (k - 1)) * 2 - 1;
        const jitter = (rng() - 0.5) * spacing * 0.08;
        offset = base * span + jitter;
      }
      const x = round1(500 + offset);
      const ribbon = round1(8 + rng() * 5);
      const y = round1(TIER_Y[tier] + ribbon);
      const tilt = round2((rng() - 0.5) * 7);
      const delay = round2(0.42 + order * 0.048 + rng() * 0.06);
      order += 1;
      spots.push({ x, y, width, tilt, ribbon, delay, tier });
    }
  }

  return spots;
}

/** 沿每层松枝的弧线排一串暖灯，延迟错峰；纯装饰，不参与落位约束。 */
export function buildTreeLights(seed: number): TreeLight[] {
  const rng = mulberry32(hashSeed(seed ^ LIGHT_SALT));
  const lights: TreeLight[] = [];
  const perTier = [5, 6, 6, 7, 8, 8];
  for (let tier = 0; tier < TIER_Y.length; tier++) {
    const half = TIER_HALF[tier];
    const y0 = TIER_Y[tier] - 22;
    const k = perTier[tier];
    for (let j = 0; j < k; j++) {
      const t = (j + 0.5) / k;
      const mx = (1 - t) * (1 - t);
      const my = 2 * (1 - t) * t;
      const mz = t * t;
      const x = mx * (500 - half * 0.94) + my * 500 + mz * (500 + half * 0.94);
      const sag = 26 + (rng() - 0.5) * 10;
      const y = mx * y0 + my * (y0 + sag) + mz * y0;
      lights.push({
        x: round1(x),
        y: round1(y),
        size: round1(2 + rng() * 1.3),
        delay: round2((tier * 0.24 + rng() * 0.5) * -1)
      });
    }
  }
  return lights;
}

/** 冬季故事终章：选照片 + 给每张照片分配树上槽位。 */
export function buildTreeFinale(
  byDay: ReadonlyMap<string, readonly string[]>,
  dayKey: string,
  seed: number,
  limit: number,
  all: readonly string[]
): TreeFinalePlan {
  const photos = selectTreePhotos(all, byDay, dayKey, seed, limit);
  const spots = layoutTreePhotos(photos.length, seed);
  return { photos, spots, count: photos.length, hasPhotos: photos.length > 0 };
}
