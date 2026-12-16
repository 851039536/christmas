import { describe, expect, it } from 'vitest';
import {
  dayInfo,
  dayKeyOf,
  formatDay,
  monthDays,
  parseDateParam,
  parseDayKey,
  seasonOf,
  seedOf,
  shiftMonth
} from '../lib/calendar';

describe('seasonOf', () => {
  it('按月份划分气象季节', () => {
    expect(seasonOf(12)).toBe('winter');
    expect(seasonOf(1)).toBe('winter');
    expect(seasonOf(2)).toBe('winter');
    expect(seasonOf(3)).toBe('spring');
    expect(seasonOf(5)).toBe('spring');
    expect(seasonOf(6)).toBe('summer');
    expect(seasonOf(8)).toBe('summer');
    expect(seasonOf(9)).toBe('autumn');
    expect(seasonOf(11)).toBe('autumn');
  });

  it('处理季节边界与闰年', () => {
    expect(dayInfo(new Date(2026, 1, 28)).season).toBe('winter');
    expect(dayInfo(new Date(2024, 1, 29)).season).toBe('winter');
    expect(dayInfo(new Date(2026, 2, 1)).season).toBe('spring');
    expect(dayInfo(new Date(2026, 4, 31)).season).toBe('spring');
    expect(dayInfo(new Date(2026, 5, 1)).season).toBe('summer');
    expect(dayInfo(new Date(2026, 7, 31)).season).toBe('summer');
    expect(dayInfo(new Date(2026, 8, 1)).season).toBe('autumn');
    expect(dayInfo(new Date(2026, 10, 30)).season).toBe('autumn');
    expect(dayInfo(new Date(2026, 11, 1)).season).toBe('winter');
  });
});

describe('dayInfo', () => {
  it('生成稳定的年月日与种子', () => {
    const day = dayInfo(new Date(2026, 11, 9));
    expect(day.key).toBe('2026-12-09');
    expect(day.year).toBe(2026);
    expect(day.month).toBe(12);
    expect(day.day).toBe(9);
    expect(day.season).toBe('winter');
    expect(day.seed).toBe(20261209);
    expect(day.weekday).toBe('星期三');
    expect(formatDay(day)).toBe('2026年12月9日 · 星期三');
  });

  it('同一天多次生成结果一致', () => {
    const a = dayInfo(new Date(2026, 3, 15));
    const b = dayInfo(new Date(2026, 3, 15));
    expect(b.seed).toBe(a.seed);
    expect(b.key).toBe(a.key);
  });
});

describe('parseDateParam', () => {
  it('解析 ?date=YYYY-MM-DD', () => {
    const date = parseDateParam('?date=2026-04-01');
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(3);
    expect(date.getDate()).toBe(1);
  });

  it('非法日期回落到今天', () => {
    const invalid = parseDateParam('?date=2026-02-30');
    expect(dayInfo(invalid).key).not.toBe('2026-02-30');
    expect(parseDateParam('?date=hello').getTime()).toBeGreaterThan(0);
    expect(parseDateParam('').getTime()).toBeGreaterThan(0);
  });
});

describe('monthDays', () => {
  it('首日偏移与天数正确', () => {
    const { firstWeekday, days } = monthDays({ year: 2026, month: 12 });
    expect(firstWeekday).toBe(2); // 2026-12-01 是周二
    expect(days).toHaveLength(31);
    expect(days[0].key).toBe('2026-12-01');
    expect(days[30]).toEqual({ key: '2026-12-31', day: 31 });
  });

  it('闰年二月 29 天、平年 28 天', () => {
    expect(monthDays({ year: 2024, month: 2 }).days).toHaveLength(29);
    expect(monthDays({ year: 2026, month: 2 }).days).toHaveLength(28);
    expect(monthDays({ year: 2100, month: 2 }).days).toHaveLength(28); // 整百年不闰
  });
});

describe('shiftMonth', () => {
  it('跨年进位与退位', () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth({ year: 2026, month: 6 }, 7)).toEqual({ year: 2027, month: 1 });
  });
});

describe('seedOf / dayKeyOf', () => {
  it('种子与 key 格式固定', () => {
    expect(seedOf(2026, 12, 9)).toBe(20261209);
    expect(seedOf(2026, 1, 5)).toBe(20260105);
    expect(dayKeyOf(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(parseDayKey('2026-01-05')?.getDate()).toBe(5);
    expect(parseDayKey('2026-1-5')).toBeNull();
  });
});
