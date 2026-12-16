import { describe, expect, it } from 'vitest';
import { CONFIG } from '../config';
import { orderedDelay, relDelay } from '../lib/timing';

describe('relDelay', () => {
  it('减去主景基准并保留两位', () => {
    expect(relDelay(2)).toBe('0.00s');
    expect(relDelay(3.4)).toBe('1.40s');
    expect(relDelay(2.05)).toBe('0.05s');
  });

  it('早于基准的延迟归零，不出现负值', () => {
    expect(relDelay(0)).toBe('0.00s');
    expect(relDelay(CONFIG.treeBase - 1)).toBe('0.00s');
  });
});

describe('orderedDelay', () => {
  const base = 2;
  const step = 0.5;

  it('forward 按索引递增', () => {
    expect([0, 1, 2].map((i) => orderedDelay(i, 3, 'forward', base, step))).toEqual([2, 2.5, 3]);
  });

  it('reverse 按索引递减', () => {
    expect([0, 1, 2].map((i) => orderedDelay(i, 3, 'reverse', base, step))).toEqual([3, 2.5, 2]);
  });

  it('split 从中间向两侧展开（同距时左侧先）', () => {
    // count=3：中心 1 最先，其次 0，最后 2
    expect([0, 1, 2].map((i) => orderedDelay(i, 3, 'split', base, step))).toEqual([2.5, 2, 3]);
    // count=5：中心 2 → 1 → 3 → 0 → 4
    expect([0, 1, 2, 3, 4].map((i) => orderedDelay(i, 5, 'split', base, step))).toEqual([
      3.5, 2.5, 2, 3, 4
    ]);
  });

  it('单元素与空集合不会出错', () => {
    expect(orderedDelay(0, 1, 'split', base, step)).toBe(base);
    expect(Number.isFinite(orderedDelay(0, 0, 'split', base, step))).toBe(true);
  });
});
