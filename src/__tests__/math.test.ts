import { describe, expect, it } from 'vitest';
import { clamp, rnd, round1, round2, roundTo } from '../lib/math';
import { mulberry32 } from '../lib/random';

describe('clamp', () => {
  it('夹在区间内', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(42, 0, 10)).toBe(10);
    expect(clamp(0, 0, 0)).toBe(0);
  });

  it('负数与小数区间同样成立', () => {
    expect(clamp(-0.5, -1, 1)).toBe(-0.5);
    expect(clamp(-9, -1, 1)).toBe(-1);
  });
});

describe('rnd', () => {
  it('落在 [min, max) 内', () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 50; i++) {
      const value = rnd(rng, 10, 20);
      expect(value).toBeGreaterThanOrEqual(10);
      expect(value).toBeLessThan(20);
    }
  });

  it('同一种子得到同一序列', () => {
    const a = mulberry32(11);
    const b = mulberry32(11);
    expect([rnd(a, 0, 1), rnd(a, 0, 1)]).toEqual([rnd(b, 0, 1), rnd(b, 0, 1)]);
  });
});

describe('roundTo', () => {
  it('按位数四舍五入', () => {
    expect(roundTo(0.123456, 3)).toBe(0.123);
    expect(roundTo(1.987, 2)).toBe(1.99);
    expect(roundTo(-2.555, 1)).toBe(-2.6);
    expect(roundTo(7, 0)).toBe(7);
  });

  it('整数不受影响', () => {
    expect(roundTo(2026, 3)).toBe(2026);
  });
});

describe('round1 / round2', () => {
  it('分别保留一位和两位小数', () => {
    expect(round1(12.345)).toBe(12.3);
    expect(round2(12.345)).toBe(12.35);
    expect(round1(-0.06)).toBe(-0.1);
  });
});
