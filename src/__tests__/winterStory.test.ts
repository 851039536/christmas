import { describe, expect, it } from 'vitest';
import { dayInfo } from '../lib/calendar';
import { holidayOf } from '../lib/holidays';
import { WINTER_PHOTO_SLOTS } from '../lib/scenePhotoSlots';
import { allocateStoryPhotos, buildWinterStory } from '../lib/winterStory';
import type { DayInfo } from '../types';

const POOL = Array.from({ length: 24 }, (_, index) => `photos/p${index + 1}.jpg`);
const CHRISTMAS = dayInfo(new Date(2026, 11, 25));
const EVE = dayInfo(new Date(2026, 11, 24));
const ORDINARY = dayInfo(new Date(2026, 11, 15));

const SCENE_SEQUENCE = [
  'winter-tree',
  'winter-snowman',
  'winter-wreath',
  'winter-cottage',
  'winter-hearth',
  'winter-sleigh',
  'winter-village',
  'winter-lantern'
];
const TOTAL_SLOTS = SCENE_SEQUENCE.reduce(
  (sum, id) => sum + WINTER_PHOTO_SLOTS[id as keyof typeof WINTER_PHOTO_SLOTS].length,
  0
);

function filled(plan: ReturnType<typeof buildWinterStory>): string[] {
  return plan.acts.flatMap((act) => act.photos.filter((src): src is string => Boolean(src)));
}

describe('buildWinterStory', () => {
  it('同一天 + 同一图池 + 同一轮次结果完全一致', () => {
    expect(buildWinterStory(ORDINARY, POOL, 0)).toEqual(buildWinterStory(ORDINARY, POOL, 0));
    expect(buildWinterStory(CHRISTMAS, POOL, 1)).toEqual(buildWinterStory(CHRISTMAS, POOL, 1));
  });

  it('固定 8 幕：八个冬季模板依次出场、幕标题与顺序固定', () => {
    for (let date = 1; date <= 31; date++) {
      const day: DayInfo = dayInfo(new Date(2026, 11, date));
      const story = buildWinterStory(day, POOL);
      expect(story.acts).toHaveLength(8);
      expect(story.acts.map((act) => act.id)).toEqual([
        'light',
        'company',
        'gather',
        'haven',
        'hearth',
        'gift',
        'village',
        'vigil'
      ]);
      expect(story.acts.map((act) => act.label)).toEqual([
        '第一幕 · 点亮',
        '第二幕 · 相伴',
        '第三幕 · 团圆',
        '第四幕 · 归处',
        '第五幕 · 炉火',
        '第六幕 · 赠礼',
        '第七幕 · 灯火',
        '第八幕 · 守夜'
      ]);
      expect(story.acts.map((act) => act.scene.id)).toEqual(SCENE_SEQUENCE);
      story.acts.forEach((act) => {
        expect(Number.isFinite(act.scene.seed)).toBe(true);
        expect(act.narration.length).toBeGreaterThan(0);
      });
      // 八幕参数种子互不相同，场景变体不会互相复制
      expect(new Set(story.acts.map((act) => act.scene.seed)).size).toBe(8);
    }
  });

  it('不同日期会换场景变体与旁白，故事内容不是每天一样', () => {
    const stories = Array.from({ length: 31 }, (_, index) =>
      buildWinterStory(dayInfo(new Date(2026, 11, index + 1)), POOL)
    );
    expect(new Set(stories.map((story) => JSON.stringify(story))).size).toBeGreaterThan(1);
    expect(new Set(stories.map((story) => story.acts[0].narration)).size).toBeGreaterThan(1);
    expect(new Set(stories.map((story) => story.acts[1].narration)).size).toBeGreaterThan(1);
    expect(new Set(stories.map((story) => story.acts[0].scene.seed)).size).toBe(31);
  });

  it('平安夜 / 圣诞日用节日开场、收尾与祝词', () => {
    const christmas = buildWinterStory(CHRISTMAS, POOL);
    const eve = buildWinterStory(EVE, POOL);
    expect(christmas.acts[0].narration).toContain('圣诞快乐');
    expect(christmas.acts[7].narration).toBe('愿灯火可亲，愿来年胜意。');
    expect(christmas.wish).toBe(holidayOf(CHRISTMAS)?.wish);
    expect(eve.acts[0].narration).toContain('平安夜');
    expect(eve.acts[7].narration).toBe('愿平安喜乐，长伴左右。');
    expect(eve.wish).toBe(holidayOf(EVE)?.wish);
    // 普通冬日不套用节日开场
    const ordinary = buildWinterStory(ORDINARY, POOL);
    expect(ordinary.acts[7].narration).not.toBe(christmas.acts[7].narration);
  });

  it('每幕槽位数与冬季模板的静态槽位一致', () => {
    const story = buildWinterStory(ORDINARY, POOL);
    const expected = SCENE_SEQUENCE.map(
      (id) => WINTER_PHOTO_SLOTS[id as keyof typeof WINTER_PHOTO_SLOTS].length
    );
    expect(story.acts.map((act) => act.maxSlots)).toEqual(expected);
    expect(story.acts.map((act) => act.photos.length)).toEqual(expected);
    expect(TOTAL_SLOTS).toBeGreaterThan(8);
  });

  it('图池为空时所有槽位回落，不报错', () => {
    const story = buildWinterStory(ORDINARY, []);
    expect(filled(story)).toEqual([]);
    expect(story.distinctPhotos).toBe(0);
    story.acts.forEach((act) => {
      expect(act.photos).toHaveLength(act.maxSlots);
      expect(act.photos.every((src) => src === null)).toBe(true);
    });
  });

  it('只有 1 张照片时每幕恰好用 1 次，其余槽位留空回落', () => {
    const single = ['photos/only.jpg'];
    const story = buildWinterStory(ORDINARY, single);
    expect(story.distinctPhotos).toBe(1);
    story.acts.forEach((act) => {
      const used = act.photos.filter(Boolean);
      expect(used).toEqual([single[0]]);
      expect(act.photos[0]).toBe(single[0]);
      expect(act.photos.slice(1).every((src) => src === null)).toBe(true);
    });
  });

  it('多张照片时每幕至少 1 张、同幕不重复、均匀铺开', () => {
    const pool = POOL.slice(0, 5);
    const story = buildWinterStory(ORDINARY, pool);
    story.acts.forEach((act) => {
      const used = act.photos.filter((src): src is string => Boolean(src));
      expect(used.length).toBeGreaterThanOrEqual(1);
      expect(used.length).toBeLessThanOrEqual(Math.min(act.maxSlots, pool.length));
      expect(new Set(used).size).toBe(used.length);
      used.forEach((src) => expect(pool).toContain(src));
    });
    expect(story.distinctPhotos).toBe(pool.length);
    // 图池张数不少于单幕最大槽位（3）时，所有槽位都能填满；跨幕允许重复出现同一张
    expect(filled(story).length).toBe(TOTAL_SLOTS);
  });

  it('图池只有 2 张时单幕最多用 2 张，不会在同幕里重复', () => {
    const pool = POOL.slice(0, 2);
    const story = buildWinterStory(ORDINARY, pool);
    expect(story.distinctPhotos).toBe(2);
    story.acts.forEach((act) => {
      const used = act.photos.filter((src): src is string => Boolean(src));
      expect(used).toHaveLength(Math.min(act.maxSlots, 2));
      expect(new Set(used).size).toBe(used.length);
    });
  });

  it('图池充足时所有槽位都被填满且跨幕轮转不重复', () => {
    const story = buildWinterStory(ORDINARY, POOL);
    expect(filled(story)).toHaveLength(TOTAL_SLOTS);
    expect(new Set(filled(story)).size).toBe(TOTAL_SLOTS);
    expect(story.distinctPhotos).toBe(TOTAL_SLOTS);
  });

  it('轮次 wave 让新一轮从不同的照片开始', () => {
    const pool = POOL.slice(0, 8);
    const plans = [0, 1, 2].map((wave) => buildWinterStory(ORDINARY, pool, wave));
    const signatures = plans.map((plan) => JSON.stringify(plan.acts.map((act) => act.photos)));
    expect(new Set(signatures).size).toBe(3);
    expect(plans[0].wish).toBe(plans[1].wish);
  });

  it('allocateStoryPhotos 直接调用时保持同样不变量', () => {
    const rng = () => 0.42;
    expect(allocateStoryPhotos([], [3, 1], rng)).toEqual([
      [null, null, null],
      [null]
    ]);
    const single = allocateStoryPhotos(['a'], [2, 2], () => 0.5);
    expect(single).toEqual([
      ['a', null],
      ['a', null]
    ]);
  });
});
