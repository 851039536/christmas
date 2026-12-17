import { describe, expect, it } from 'vitest';
import {
  allocateTreeTiers,
  buildTreeFinale,
  buildTreeLights,
  layoutTreePhotos,
  selectTreePhotos,
  TREE_FRAME_RATIO,
  TREE_STAGE,
  treeFrameWidth
} from '../lib/treeFinale';

const ALL = Array.from({ length: 45 }, (_, index) => `photos/p${String(index + 1).padStart(2, '0')}.jpg`);

function buildByDay(days: number): Map<string, string[]> {
  const map = new Map<string, string[]>();
  let cursor = 0;
  for (let i = 0; i < days && cursor < ALL.length; i++) {
    const month = String(1 + Math.floor(i / 2)).padStart(2, '0');
    const day = String(10 + (i % 15)).padStart(2, '0');
    const key = `2026-${month}-${day}`;
    const size = Math.min(i < 5 ? 3 : 2, ALL.length - cursor);
    map.set(key, ALL.slice(cursor, cursor + size));
    cursor += size;
  }
  return map;
}

const BY_DAY = buildByDay(20);
const DAY_KEY = '2026-05-18';
const SEED = 20261225;

describe('selectTreePhotos', () => {
  it('空相册返回空数组，limit 为 0 也不抽取', () => {
    expect(selectTreePhotos([], new Map(), DAY_KEY, SEED, 30)).toEqual([]);
    expect(selectTreePhotos(ALL, BY_DAY, DAY_KEY, SEED, 0)).toEqual([]);
  });

  it('去重、不超过上限，同种子结果稳定', () => {
    const withDup = [...ALL, ALL[0], ALL[1]];
    const picked = selectTreePhotos(withDup, BY_DAY, DAY_KEY, SEED, 30);
    expect(picked.length).toBe(30);
    expect(new Set(picked).size).toBe(30);
    expect(selectTreePhotos(withDup, BY_DAY, DAY_KEY, SEED, 30)).toEqual(picked);
    expect(new Set(selectTreePhotos(ALL, BY_DAY, DAY_KEY, SEED, 15)).size).toBe(15);
  });

  it('从当天所在日期组开始轮转，跨日期均匀分布', () => {
    const picked = selectTreePhotos(ALL, BY_DAY, DAY_KEY, SEED, 30);
    const today = BY_DAY.get(DAY_KEY) ?? [];
    expect(today).toContain(picked[0]);

    const groupCounts = [...BY_DAY.values()].map(
      (group) => group.filter((src) => picked.includes(src)).length
    );
    expect(Math.max(...groupCounts) - Math.min(...groupCounts)).toBeLessThanOrEqual(1);
    expect(groupCounts.filter((n) => n > 0).length).toBe(BY_DAY.size);
  });

  it('limit 小于相册张数时按顺序截断，limit 大于相册张数时全部返回', () => {
    const small = ALL.slice(0, 8);
    expect(selectTreePhotos(small, BY_DAY, DAY_KEY, SEED, 30)).toHaveLength(8);
    const fifteen = selectTreePhotos(ALL, BY_DAY, DAY_KEY, SEED, 15);
    const thirty = selectTreePhotos(ALL, BY_DAY, DAY_KEY, SEED, 30);
    expect(thirty.slice(0, 15)).toEqual(fifteen);
  });

  it('没有日期归属的照片也能补进结果', () => {
    const picked = selectTreePhotos(ALL, new Map(), '2026-12-25', SEED, 30);
    expect(picked).toHaveLength(30);
    expect(new Set(picked).size).toBe(30);
  });
});

describe('allocateTreeTiers', () => {
  it('0–30 张的总数保持不变，15 张为最小形态，30 张挂满', () => {
    for (let n = 0; n <= 30; n++) {
      const counts = allocateTreeTiers(n);
      expect(counts).toHaveLength(6);
      expect(counts.reduce((sum, value) => sum + value, 0)).toBe(n);
    }
    expect(allocateTreeTiers(15)).toEqual([1, 2, 2, 3, 3, 4]);
    expect(allocateTreeTiers(30)).toEqual([2, 4, 5, 6, 6, 7]);
    expect(allocateTreeTiers(40).reduce((sum, value) => sum + value, 0)).toBe(30);
  });
});

describe('layoutTreePhotos', () => {
  it('0 张没有槽位；15–30 张每张都有合法槽位且覆盖全部松枝层', () => {
    expect(layoutTreePhotos(0, SEED)).toEqual([]);
    for (let n = 15; n <= 30; n++) {
      const spots = layoutTreePhotos(n, SEED);
      expect(spots).toHaveLength(n);
      expect(new Set(spots.map((spot) => spot.tier)).size).toBe(6);
      for (const spot of spots) {
        expect(spot.width).toBe(treeFrameWidth(n));
        expect(spot.x - spot.width / 2).toBeGreaterThanOrEqual(40);
        expect(spot.x + spot.width / 2).toBeLessThanOrEqual(TREE_STAGE.width - 40);
        expect(spot.y).toBeGreaterThanOrEqual(190);
        expect(spot.y + spot.width * TREE_FRAME_RATIO).toBeLessThanOrEqual(TREE_STAGE.height - 40);
        expect(Number.isFinite(spot.tilt)).toBe(true);
        expect(spot.ribbon).toBeGreaterThanOrEqual(8);
        expect(spot.delay).toBeGreaterThan(0);
      }
    }
  });

  it('同一层相邻照片留有间距，不会互相重叠', () => {
    for (let n = 15; n <= 30; n++) {
      const spots = layoutTreePhotos(n, SEED + n);
      const tiers = new Map<number, (typeof spots)[number][]>();
      spots.forEach((spot) => {
        const list = tiers.get(spot.tier);
        if (list) list.push(spot);
        else tiers.set(spot.tier, [spot]);
      });
      tiers.forEach((list) => {
        const sorted = list.slice().sort((a, b) => a.x - b.x);
        for (let i = 1; i < sorted.length; i++) {
          const gap = sorted[i].x - sorted[i - 1].x;
          expect(gap).toBeGreaterThan((sorted[i].width + sorted[i - 1].width) / 2 + 2);
        }
      });
    }
  });

  it('同种子稳定，不同种子会改变倾角或落位', () => {
    expect(layoutTreePhotos(24, SEED)).toEqual(layoutTreePhotos(24, SEED));
    expect(layoutTreePhotos(24, SEED)).not.toEqual(layoutTreePhotos(24, SEED + 1));
  });

  it('张数越多相框越小，但不能小于下限', () => {
    expect(treeFrameWidth(15)).toBeGreaterThan(treeFrameWidth(30));
    expect(treeFrameWidth(30)).toBeGreaterThanOrEqual(50);
    expect(treeFrameWidth(0)).toBe(0);
  });
});

describe('buildTreeFinale 与树灯', () => {
  it('照片与槽位一一对应，空相册得到无照片的合法计划', () => {
    const plan = buildTreeFinale(BY_DAY, DAY_KEY, SEED, 30, ALL);
    expect(plan.count).toBe(30);
    expect(plan.hasPhotos).toBe(true);
    expect(plan.spots).toHaveLength(plan.photos.length);

    const empty = buildTreeFinale(new Map(), DAY_KEY, SEED, 30, []);
    expect(empty).toEqual({ photos: [], spots: [], count: 0, hasPhotos: false });
  });

  it('树灯数量充足、坐标在舞台内且同种子稳定', () => {
    const lights = buildTreeLights(SEED);
    expect(lights.length).toBeGreaterThanOrEqual(35);
    lights.forEach((light) => {
      expect(light.x).toBeGreaterThan(0);
      expect(light.x).toBeLessThan(TREE_STAGE.width);
      expect(light.y).toBeGreaterThan(0);
      expect(light.y).toBeLessThan(TREE_STAGE.height);
      expect(light.size).toBeGreaterThan(0);
      expect(light.delay).toBeLessThanOrEqual(0);
    });
    expect(buildTreeLights(SEED)).toEqual(lights);
    expect(buildTreeLights(SEED + 1)).not.toEqual(lights);
  });
});
