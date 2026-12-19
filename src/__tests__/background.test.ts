import { describe, expect, it } from 'vitest';
import { SEASONS as SEASON_THEMES } from '../config';
import {
  FLURRY_LEAD,
  SNOW_LAYERS,
  backgroundRecipe,
  createFlurryFlakes,
  createSnowParticles,
  flurryPeriod,
  pickAccent,
  recipeStyle,
  snowLayerCount
} from '../lib/background';
import type { SnowLayer } from '../lib/background';
import { hashSeed, mulberry32 } from '../lib/random';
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

describe('冬季落雪分层', () => {
  const LAYERS: SnowLayer[] = [0, 1, 2];

  it('单层数量受上下限约束并随宽度单调不减', () => {
    for (const layer of LAYERS) {
      const spec = SNOW_LAYERS[layer];
      let prev = 0;
      for (const width of [320, 390, 768, 1024, 1440, 1920, 2560, 3440]) {
        const count = snowLayerCount(layer, width, 1);
        expect(count).toBeGreaterThanOrEqual(spec.min);
        expect(count).toBeLessThanOrEqual(spec.max);
        expect(count).toBeGreaterThanOrEqual(prev);
        prev = count;
      }
    }
  });

  it('密度倍率同向缩放每层数量', () => {
    for (const layer of LAYERS) {
      const base = snowLayerCount(layer, 1440, 1);
      expect(snowLayerCount(layer, 1440, 1.28)).toBeGreaterThan(base);
      expect(snowLayerCount(layer, 1440, 0.78)).toBeLessThan(base);
    }
  });

  it('桌面与手机总量落在设计区间', () => {
    const total = (width: number): number =>
      LAYERS.reduce<number>((sum, layer) => sum + snowLayerCount(layer, width, 1), 0);
    expect(total(1440)).toBeGreaterThanOrEqual(27);
    expect(total(1440)).toBeLessThanOrEqual(45);
    expect(total(390)).toBeGreaterThanOrEqual(9);
    expect(total(390)).toBeLessThanOrEqual(15);
  });
});

describe('createSnowParticles', () => {
  const make = (wind = 0, density = 1, speed = 1) =>
    createSnowParticles({
      width: 1440,
      height: 900,
      density,
      speed,
      wind,
      rng: mulberry32(hashSeed(20261225))
    });

  it('同种子结果完全一致', () => {
    expect(make()).toEqual(make());
  });

  it('每片雪花都落在所属景深层的参数范围内', () => {
    for (const flake of make()) {
      expect(flake.kind).toBe('snow');
      expect(flake.layer).toBeDefined();
      const spec = SNOW_LAYERS[flake.layer ?? 0];
      expect(flake.r).toBeGreaterThanOrEqual(spec.rMin);
      expect(flake.r).toBeLessThanOrEqual(spec.rMax);
      expect(flake.a).toBeGreaterThanOrEqual(spec.alphaMin);
      expect(flake.a).toBeLessThanOrEqual(spec.alphaMax);
      expect(flake.vy).toBeGreaterThanOrEqual(spec.vyMin);
      expect(flake.vy).toBeLessThanOrEqual(spec.vyMax);
      expect(flake.sway ?? 0).toBeGreaterThanOrEqual(spec.swayMin);
      expect(flake.sway ?? 0).toBeLessThanOrEqual(spec.swayMax);
      expect(flake.swaySpeed ?? 0).toBeGreaterThanOrEqual(spec.swaySpeedMin);
      expect(flake.swaySpeed ?? 0).toBeLessThanOrEqual(spec.swaySpeedMax);
      expect(flake.spin).toBeGreaterThanOrEqual(spec.spinMin);
      expect(flake.spin).toBeLessThanOrEqual(spec.spinMax);
      expect(Math.abs(flake.vx)).toBeLessThanOrEqual(2.5);
      expect(flake.y).toBeGreaterThanOrEqual(-900 * 0.2);
      expect(flake.y).toBeLessThanOrEqual(900 * 0.9);
    }
  });

  it('按远 → 中 → 近顺序生成，每层数量与色号交替一致', () => {
    const flakes = make();
    const counts = [0, 1, 2].map((layer) => snowLayerCount(layer as SnowLayer, 1440, 1));
    expect(flakes).toHaveLength(counts[0] + counts[1] + counts[2]);
    let cursor = 0;
    for (const layer of [0, 1, 2] as SnowLayer[]) {
      const chunk = flakes.slice(cursor, cursor + counts[layer]);
      expect(chunk).toHaveLength(counts[layer]);
      expect(chunk.every((flake) => flake.layer === layer)).toBe(true);
      expect(chunk.map((flake) => flake.tone)).toEqual(
        chunk.map((_, index) => (index % 2 === 0 ? 0 : 1))
      );
      cursor += counts[layer];
    }
  });

  it('入场时间递增并在 1.5–3.9 秒内铺开', () => {
    const flakes = make();
    flakes.forEach((flake, index) => {
      expect(flake.at).toBeGreaterThanOrEqual(1.5);
      expect(flake.at).toBeLessThan(3.9);
      if (index > 0) expect(flake.at).toBeGreaterThan(flakes[index - 1].at);
    });
  });

  it('风向按景深层系数偏移横向速度，速度倍率同向缩放', () => {
    const calm = make(0, 1, 1);
    const west = make(-1, 1, 1);
    const east = make(1, 1, 1);
    expect(east).toHaveLength(calm.length);
    for (let i = 0; i < calm.length; i++) {
      const spec = SNOW_LAYERS[calm[i].layer ?? 0];
      expect(east[i].vx - west[i].vx).toBeCloseTo(8 * spec.windFactor);
    }
    expect(make(0, 1, 2)[0].vy).toBeCloseTo(calm[0].vy * 2);
  });
});

describe('冬季阵雪点缀', () => {
  const make = (width = 1440, height = 900, density = 1, speed = 1, seed = 20261210) =>
    createFlurryFlakes({ width, height, density, speed, rng: mulberry32(hashSeed(seed)) });

  it('同种子结果完全一致', () => {
    expect(make()).toEqual(make());
  });

  it('整阵同向，数量、位置、速度在范围内，色号交替', () => {
    const countOf = (width: number): number =>
      Math.round(Math.min(44, Math.max(16, Math.round(width / 42))) * 1);
    for (const width of [390, 1440, 2560]) {
      const flakes = make(width);
      expect(flakes).toHaveLength(countOf(width));
      expect(flakes.length).toBeGreaterThan(0);
      const dir = Math.sign(flakes[0].vx);
      for (const flake of flakes) {
        expect(Math.sign(flake.vx)).toBe(dir);
        expect(Math.abs(flake.vx)).toBeGreaterThanOrEqual(340);
        expect(Math.abs(flake.vx)).toBeLessThanOrEqual(420);
        expect(flake.vy).toBeGreaterThanOrEqual(70);
        expect(flake.vy).toBeLessThanOrEqual(130);
        expect(flake.y).toBeGreaterThanOrEqual(900 * 0.06);
        expect(flake.y).toBeLessThanOrEqual(900 * 0.62);
        expect([0, 1]).toContain(flake.layer);
        expect(flake.life).toBeGreaterThan(0);
        expect(flake.delay).toBeGreaterThanOrEqual(0);
        expect(flake.delay).toBeLessThan(0.5);
      }
      expect(flakes.map((flake) => flake.tone)).toEqual(
        flakes.map((_, index) => (index % 2 === 0 ? 0 : 1))
      );
    }
  });

  it('密度与速度倍率同向缩放数量与横向速度', () => {
    const base = make(1440, 900, 1, 1);
    expect(make(1440, 900, 1.28, 1).length).toBeGreaterThan(base.length);
    expect(base.length).toBeGreaterThan(make(1440, 900, 0.78, 1).length);
    const fast = make(1440, 900, 1, 2);
    for (let i = 0; i < base.length; i++) {
      expect(Math.abs(fast[i].vx)).toBeCloseTo(Math.abs(base[i].vx) * 2);
    }
  });

  it('阵风周期足够长，每一阵都在下一阵开始前掠完', () => {
    for (const width of [390, 768, 1440, 1920, 2560, 3440]) {
      for (const speed of [0.86, 1, 1.18]) {
        const flakes = make(width, 900, 1, speed);
        const maxEnd = flakes.reduce(
          (max, flake) => Math.max(max, FLURRY_LEAD + flake.delay + flake.life),
          0
        );
        expect(maxEnd).toBeLessThan(flurryPeriod(width));
      }
    }
  });

  it('冬季点缀候选包含阵雪与流星', () => {
    expect(SEASON_THEMES.winter.accents).toContain('flurry');
    expect(SEASON_THEMES.winter.accents).toContain('meteors');
  });
});
