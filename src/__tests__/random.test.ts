import { describe, expect, it } from 'vitest';
import { hashSeed, int, mulberry32, sample, shuffle } from '../lib/random';

describe('mulberry32', () => {
  it('同一种子得到同一序列', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 20; i++) {
      expect(a()).toBe(b());
    }
  });

  it('不同种子产生不同结果', () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it('输出落在 [0, 1)', () => {
    const rng = mulberry32(20261209);
    for (let i = 0; i < 100; i++) {
      const value = rng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('hashSeed', () => {
  it('对同一种子稳定且与原始值不同', () => {
    expect(hashSeed(20261209)).toBe(hashSeed(20261209));
    expect(hashSeed(20261209)).not.toBe(20261209);
  });
});

describe('int', () => {
  it('落在闭区间内', () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 200; i++) {
      const value = int(rng, 1, 3);
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(3);
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});

describe('sample', () => {
  const pool = ['a', 'b', 'c', 'd', 'e'];

  it('不重复且来自原数组', () => {
    const rng = mulberry32(99);
    for (let count = 0; count <= 5; count++) {
      const picked = sample(rng, pool, count);
      expect(picked).toHaveLength(count);
      expect(new Set(picked).size).toBe(count);
      picked.forEach((item) => expect(pool).toContain(item));
    }
  });

  it('超过图池大小时截断', () => {
    expect(sample(mulberry32(1), ['a'], 3)).toEqual(['a']);
    expect(sample(mulberry32(1), [], 2)).toEqual([]);
  });
});

describe('shuffle', () => {
  it('保留全部元素', () => {
    const shuffled = shuffle(mulberry32(5), ['a', 'b', 'c', 'd']);
    expect([...shuffled].sort()).toEqual(['a', 'b', 'c', 'd']);
  });
});
