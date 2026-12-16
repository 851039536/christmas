import { describe, expect, it } from 'vitest';
import { SEASONS as SEASON_THEMES } from '../config';
import { backgroundRecipe, pickAccent, recipeStyle } from '../lib/background';
import type { Season } from '../types';

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];

describe('backgroundRecipe', () => {
  it('同一天同季节结果完全一致', () => {
    const a = backgroundRecipe(20261225, 'winter');
    const b = backgroundRecipe(20261225, 'winter');
    expect(a).toEqual(b);
  });

  it('相邻日期与不同季节产生不同配方', () => {
    const a = backgroundRecipe(20261225, 'winter');
    const b = backgroundRecipe(20261226, 'winter');
    const c = backgroundRecipe(20261225, 'spring');
    expect(a).not.toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('所有字段落在设计范围内', () => {
    for (const season of SEASONS) {
      for (const seed of [20260101, 20260615, 20261231, 21000229]) {
        const recipe = backgroundRecipe(seed, season);
        expect(recipe.light).toBeGreaterThanOrEqual(-1);
        expect(recipe.light).toBeLessThanOrEqual(1);
        expect(recipe.warm).toBeGreaterThanOrEqual(-1);
        expect(recipe.warm).toBeLessThanOrEqual(1);
        expect(recipe.vignette).toBeGreaterThanOrEqual(0.15);
        expect(recipe.vignette).toBeLessThanOrEqual(0.75);
        expect(recipe.skyY).toBeGreaterThanOrEqual(24);
        expect(recipe.skyY).toBeLessThanOrEqual(46);
        expect(recipe.density).toBeGreaterThanOrEqual(0.78);
        expect(recipe.density).toBeLessThanOrEqual(1.28);
        expect(recipe.speed).toBeGreaterThan(0.7);
        expect(recipe.speed).toBeLessThan(1.4);
        expect(recipe.horizon).toBeGreaterThanOrEqual(0.65);
        expect(recipe.horizon).toBeLessThanOrEqual(1.4);
        expect(recipe.twinkle).toBeGreaterThanOrEqual(0.82);
        expect(recipe.twinkle).toBeLessThanOrEqual(1.32);
        expect(recipe.haloShift).toBeGreaterThanOrEqual(-1);
        expect(recipe.haloShift).toBeLessThanOrEqual(1);
        expect(recipe.ambient).toBeGreaterThanOrEqual(0.8);
        expect(recipe.ambient).toBeLessThanOrEqual(1.25);
      }
    }
  });

  it('连续 30 天的配方不重复', () => {
    const seen = new Set<string>();
    for (let day = 1; day <= 30; day++) {
      const recipe = backgroundRecipe(20261200 + day, 'winter');
      seen.add(JSON.stringify(recipe));
    }
    expect(seen.size).toBe(30);
  });
});

describe('recipeStyle', () => {
  it('输出五个 CSS 变量并保留两位以上精度', () => {
    const style = recipeStyle(backgroundRecipe(20261225, 'winter'));
    expect(Object.keys(style).sort()).toEqual([
      '--day-ambient',
      '--day-light',
      '--day-sky-y',
      '--day-vignette',
      '--day-warm'
    ]);
    expect(style['--day-sky-y']).toMatch(/%$/);
    expect(Number(style['--day-light'])).toBeLessThanOrEqual(1);
    expect(Number(style['--day-ambient'])).toBeGreaterThanOrEqual(0.8);
  });
});

describe('pickAccent', () => {
  it('只从当季候选中挑选', () => {
    for (const season of SEASONS) {
      for (const seed of [20260101, 20260315, 20260704, 20261001, 20261225]) {
        expect(SEASON_THEMES[season].accents).toContain(pickAccent(seed, season));
      }
    }
  });

  it('同一天同季节稳定', () => {
    expect(pickAccent(20261225, 'winter')).toBe(pickAccent(20261225, 'winter'));
    expect(pickAccent(20260410, 'spring')).toBe(pickAccent(20260410, 'spring'));
  });

  it('连续 40 天每季至少出现两种不同形态', () => {
    for (const season of SEASONS) {
      const kinds = new Set<string>();
      for (let day = 1; day <= 40; day++) {
        kinds.add(pickAccent(20260100 + day, season));
      }
      expect(kinds.size).toBeGreaterThanOrEqual(2);
    }
  });
});
