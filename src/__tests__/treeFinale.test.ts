import { describe, expect, it } from 'vitest';
import { selectTreePhotos } from '../lib/treeFinale';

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

  it('limit 小于相册张数时截断，limit 大于相册张数时全部返回', () => {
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
