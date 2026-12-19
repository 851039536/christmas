import { describe, expect, it } from 'vitest';
import {
  SWAG_VIEW,
  VINE_VIEW,
  buildSwag,
  buildVine
} from '../lib/festiveDecor';
import type { EdgeBulb, EdgeNeedle } from '../lib/festiveDecor';

function expectInBounds(needles: EdgeNeedle[], width: number, height: number): void {
  for (const n of needles) {
    for (const value of [n.x1, n.y1, n.x2, n.y2]) expect(Number.isFinite(value)).toBe(true);
    expect(n.x1).toBeGreaterThanOrEqual(0);
    expect(n.x1).toBeLessThanOrEqual(width);
    expect(n.x2).toBeGreaterThanOrEqual(0);
    expect(n.x2).toBeLessThanOrEqual(width);
    expect(n.y1).toBeGreaterThanOrEqual(0);
    expect(n.y1).toBeLessThanOrEqual(height);
    expect(n.y2).toBeGreaterThanOrEqual(0);
    expect(n.y2).toBeLessThanOrEqual(height);
  }
}

function expectBulbsInBounds(bulbs: EdgeBulb[], width: number, height: number): void {
  for (const bulb of bulbs) {
    expect(bulb.x).toBeGreaterThanOrEqual(0);
    expect(bulb.x).toBeLessThanOrEqual(width);
    expect(bulb.y).toBeGreaterThanOrEqual(0);
    expect(bulb.y).toBeLessThanOrEqual(height);
    expect(bulb.delay).toBeLessThanOrEqual(0);
  }
}

describe('buildVine', () => {
  it('同种子稳定，换种子会变化', () => {
    expect(buildVine(20261219)).toEqual(buildVine(20261219));
    expect(buildVine(20261219)).not.toEqual(buildVine(20261220));
  });

  it('松针、暖灯与挂饰数量合理且都落在画布内', () => {
    for (const seed of [20261201, 20261219, 20261225]) {
      const vine = buildVine(seed);
      expect(vine.stem.startsWith('M')).toBe(true);
      expect(vine.needles.length).toBeGreaterThanOrEqual(50);
      expect(vine.bulbs.length).toBeGreaterThanOrEqual(4);
      expect(vine.bulbs.length).toBeLessThanOrEqual(8);
      expect(vine.motifs.map((motif) => motif.kind)).toEqual(['star', 'snow', 'spark']);
      expect(vine.motifs.every((motif) => motif.hang === 0)).toBe(true);
      expectInBounds(vine.needles, VINE_VIEW.width, VINE_VIEW.height);
      expectBulbsInBounds(vine.bulbs, VINE_VIEW.width, VINE_VIEW.height);
      for (const motif of vine.motifs) {
        expect(motif.x).toBeGreaterThanOrEqual(0);
        expect(motif.x).toBeLessThanOrEqual(VINE_VIEW.width);
        expect(motif.y).toBeGreaterThanOrEqual(0);
        expect(motif.y).toBeLessThanOrEqual(VINE_VIEW.height);
        expect(motif.size).toBeGreaterThan(0);
      }
    }
  });
});

describe('buildSwag', () => {
  it('同种子稳定，换种子会变化', () => {
    expect(buildSwag(20261219)).toEqual(buildSwag(20261219));
    expect(buildSwag(20261219)).not.toEqual(buildSwag(20261220));
  });

  it('两股松枝、松针、暖灯与垂挂小饰数量合理且都在画布内', () => {
    for (const seed of [20261201, 20261219, 20261225]) {
      const swag = buildSwag(seed);
      expect(swag.stems).toHaveLength(2);
      expect(swag.stems.every((stem) => stem.startsWith('M'))).toBe(true);
      expect(swag.needles.length).toBeGreaterThanOrEqual(90);
      expect(swag.bulbs.length).toBeGreaterThanOrEqual(6);
      expect(swag.bulbs.length).toBeLessThanOrEqual(10);
      expect(swag.motifs.map((motif) => motif.kind)).toEqual(['star', 'snow', 'spark']);
      expect(swag.motifs.every((motif) => motif.hang > 0)).toBe(true);
      expectInBounds(swag.needles, SWAG_VIEW.width, SWAG_VIEW.height);
      expectBulbsInBounds(swag.bulbs, SWAG_VIEW.width, SWAG_VIEW.height);
      for (const motif of swag.motifs) {
        expect(motif.x).toBeGreaterThanOrEqual(0);
        expect(motif.x).toBeLessThanOrEqual(SWAG_VIEW.width);
        expect(motif.y).toBeGreaterThanOrEqual(0);
        expect(motif.y + motif.hang).toBeLessThan(SWAG_VIEW.height);
      }
    }
  });
});
