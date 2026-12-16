import { describe, expect, it } from 'vitest';
import { SEASONS } from '../config';
import { dayInfo } from '../lib/calendar';
import { buildDayPlan, wavePhotos } from '../lib/daily';

const POOL = ['photos/a.jpg', 'photos/b.jpg', 'photos/c.jpg', 'photos/d.jpg', 'photos/e.jpg'];
const DAY = dayInfo(new Date(2026, 11, 9));

const LAYOUTS_BY_COUNT: Record<number, string[]> = {
  1: ['hero-left', 'hero-right', 'scatter'],
  2: ['duo-split', 'duo-stack', 'scatter'],
  3: ['triptych-arc', 'filmstrip', 'scatter']
};

describe('buildDayPlan', () => {
  it('同一天 + 同一图池结果完全一致', () => {
    expect(buildDayPlan(DAY, POOL)).toEqual(buildDayPlan(DAY, POOL));
  });

  it('抽 1–3 张且不重复', () => {
    const plan = buildDayPlan(DAY, POOL);
    expect(plan.photos.length).toBeGreaterThanOrEqual(1);
    expect(plan.photos.length).toBeLessThanOrEqual(3);
    expect(new Set(plan.photos).size).toBe(plan.photos.length);
    plan.photos.forEach((src) => expect(POOL).toContain(src));
  });

  it('布局模板与抽图张数匹配', () => {
    for (let date = 1; date <= 28; date++) {
      const plan = buildDayPlan(dayInfo(new Date(2026, 8, date)), POOL);
      expect(LAYOUTS_BY_COUNT[plan.photos.length]).toContain(plan.layout);
    }
  });

  it('主景与祝词来自季节配置', () => {
    const plan = buildDayPlan(DAY, POOL);
    expect(SEASONS[DAY.season].sceneIds).toContain(plan.scene.id);
    expect(Number.isFinite(plan.scene.seed)).toBe(true);
    expect(SEASONS[DAY.season].wish).toContain(plan.wish);
  });

  it('图池不足时按数量截断', () => {
    for (const size of [0, 1, 2]) {
      const plan = buildDayPlan(DAY, POOL.slice(0, size));
      expect(plan.photos.length).toBeLessThanOrEqual(size);
      if (size === 0) expect(plan.photos).toEqual([]);
    }
  });

  it('换一天后主景 / 布局 / 抽图至少有一项变化', () => {
    const signatures = [9, 10, 11, 12, 13].map((date) =>
      JSON.stringify(buildDayPlan(dayInfo(new Date(2026, 11, date)), POOL))
    );
    expect(new Set(signatures).size).toBeGreaterThan(1);
  });

  it('节日当天优先使用节日祝词', () => {
    const christmas = dayInfo(new Date(2026, 11, 25));
    expect(buildDayPlan(christmas, POOL).wish).toBe('愿灯火可亲，愿来年胜意。');
    const midAutumn = dayInfo(new Date(2026, 8, 25));
    expect(buildDayPlan(midAutumn, POOL).wish).toBe('愿人长久，共婵娟。');
  });
});

describe('wavePhotos', () => {
  const plan = buildDayPlan(DAY, POOL);

  it('第 0 轮就是当天的抽图结果', () => {
    expect(wavePhotos(plan, POOL, 0)).toBe(plan.photos);
  });

  it('同一轮次结果一致，张数与当天相同且不重复', () => {
    const first = wavePhotos(plan, POOL, 3);
    expect(wavePhotos(plan, POOL, 3)).toEqual(first);
    expect(first.length).toBe(plan.photos.length);
    expect(new Set(first).size).toBe(first.length);
    first.forEach((src) => expect(POOL).toContain(src));
  });

  it('不同轮次会抽到不同组合', () => {
    const signatures = [1, 2, 3, 4, 5].map((wave) =>
      JSON.stringify(wavePhotos(plan, POOL, wave))
    );
    expect(new Set(signatures).size).toBeGreaterThan(1);
  });

  it('图池不够轮换时原样返回', () => {
    const single = POOL.slice(0, 1);
    const plan1 = buildDayPlan(DAY, single);
    expect(plan1.photos.length).toBe(1);
    expect(wavePhotos(plan1, single, 4)).toBe(plan1.photos);
  });
});

describe('空图池兜底', () => {
  it('没有照片时张数为 0、布局回落并返回空数组', () => {
    const plan = buildDayPlan(DAY, []);
    expect(plan.photos).toEqual([]);
    expect(plan.layout).toBe('scatter');
    expect(wavePhotos(plan, [], 3)).toEqual([]);
  });

  it('主景与祝词仍然可用', () => {
    const plan = buildDayPlan(DAY, []);
    expect(SEASONS[DAY.season].sceneIds).toContain(plan.scene.id);
    expect(SEASONS[DAY.season].wish).toContain(plan.wish);
  });
});
