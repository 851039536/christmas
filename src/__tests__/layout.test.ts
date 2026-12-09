import { describe, expect, it } from 'vitest';
import { layoutFrames } from '../lib/layout';
import type { LayoutInput } from '../lib/layout';
import type { FramePlacement, TreeBox } from '../types';

/** 固定种子的伪随机，保证布局测试可复现 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BOX: TreeBox = { left: 630, top: 150, right: 810, bottom: 700, width: 180, height: 550 };

function input(count: number, overrides: Partial<LayoutInput> = {}): LayoutInput {
  return {
    count,
    W: 1440,
    H: 900,
    headBottom: 120,
    footTop: 780,
    box: BOX,
    rng: mulberry32(42),
    ...overrides
  };
}

function overlap(a: FramePlacement, b: FramePlacement, gap: number): boolean {
  return !(
    a.x + a.size + gap < b.x ||
    a.x > b.x + b.size + gap ||
    a.y + a.size + gap < b.y ||
    a.y > b.y + b.size + gap
  );
}

function hitsTree(a: FramePlacement): boolean {
  return (
    a.x + a.size > BOX.left &&
    a.x < BOX.right &&
    a.y + a.size > BOX.top &&
    a.y < BOX.bottom
  );
}

describe('layoutFrames', () => {
  it('相框数量与配置一致', () => {
    for (const count of [6, 12, 18]) {
      expect(layoutFrames(input(count))).toHaveLength(count);
    }
  });

  it('所有相框都落在视口内', () => {
    for (const count of [6, 12, 18]) {
      const list = layoutFrames(input(count));
      list.forEach((p) => {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.x + p.size).toBeLessThanOrEqual(1440);
        expect(p.y + p.size).toBeLessThanOrEqual(900);
      });
    }
  });

  it('相框之间不重叠', () => {
    for (const count of [6, 12, 18]) {
      const list = layoutFrames(input(count));
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          expect(overlap(list[i], list[j], 0)).toBe(false);
        }
      }
    }
  });

  it('散点布局保持 20px 间距', () => {
    const list = layoutFrames(input(6));
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        expect(overlap(list[i], list[j], 20)).toBe(false);
      }
    }
  });

  it('环形布局绕开树体', () => {
    const list = layoutFrames(input(12));
    list.forEach((p) => expect(hitsTree(p)).toBe(false));
  });

  it('相框尺寸落在上下限之间', () => {
    layoutFrames(input(6)).forEach((p) => {
      expect(p.size).toBeGreaterThanOrEqual(46);
      expect(p.size).toBeLessThanOrEqual(124);
    });
    layoutFrames(input(12)).forEach((p) => {
      expect(p.size).toBeGreaterThanOrEqual(26);
      expect(p.size).toBeLessThanOrEqual(104);
    });
  });

  it('数量为 0 时返回空数组', () => {
    expect(layoutFrames(input(0))).toEqual([]);
  });
});
