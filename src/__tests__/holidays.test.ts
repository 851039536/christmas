import { describe, expect, it } from 'vitest';
import { SEASONS } from '../config';
import { HOLIDAYS, holidayOf } from '../lib/holidays';
import { isLunarNewYearEve, lunarOf, nextDay } from '../lib/lunar';
import type { DateParts } from '../lib/lunar';

const at = (year: number, month: number, day: number): DateParts => ({ year, month, day });
const pad2 = (n: number): string => (n < 10 ? `0${n}` : String(n));
const daysInMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

const LUNAR_BY_KEY = new Map<string, string>();
for (const holiday of HOLIDAYS) {
  for (const date of holiday.lunar ?? []) LUNAR_BY_KEY.set(date, holiday.id);
}
const EVE_ID = HOLIDAYS.find((holiday) => holiday.eve)?.id ?? 'chuxi';

/** 遍历公历年，按农历数据层统计节日（不受公历同日优先级影响） */
function scanYear(year: number): Map<string, string> {
  const hits = new Map<string, string>();
  for (let month = 1; month <= 12; month += 1) {
    for (let day = 1; day <= daysInMonth(year, month); day += 1) {
      const date = at(year, month, day);
      const lunar = lunarOf(date);
      if (!lunar || lunar.isLeap) continue;

      const key = `${pad2(lunar.month)}-${pad2(lunar.day)}`;
      const id = LUNAR_BY_KEY.get(key) ?? (isLunarNewYearEve(date) ? EVE_ID : null);
      if (!id) continue;

      expect(hits.has(id), `${year} 年 ${id} 重复命中`).toBe(false);
      hits.set(id, `${year}-${pad2(month)}-${pad2(day)}`);
    }
  }
  return hits;
}

describe('holidayOf 公历', () => {
  it('命中固定公历节日', () => {
    expect(holidayOf(at(2026, 12, 25))?.id).toBe('christmas');
    expect(holidayOf(at(2026, 12, 24))?.id).toBe('christmas-eve');
    expect(holidayOf(at(2026, 12, 31))?.id).toBe('new-year-eve');
    expect(holidayOf(at(2026, 1, 1))?.id).toBe('new-year');
    expect(holidayOf(at(2026, 2, 14))?.id).toBe('valentine');
    expect(holidayOf(at(2026, 10, 31))?.id).toBe('halloween');
  });

  it('普通日期返回 null', () => {
    expect(holidayOf(at(2026, 12, 26))).toBeNull();
    expect(holidayOf(at(2026, 1, 2))).toBeNull();
    expect(holidayOf(at(2026, 3, 15))).toBeNull();
  });

  it('同月不同日不会误命中', () => {
    expect(holidayOf(at(2026, 6, 25))).toBeNull();
    expect(holidayOf(at(2026, 11, 24))).toBeNull();
  });

  it('公历优先于农历', () => {
    // 2026-02-14 同时是情人节与农历腊月廿七，只出公历徽标
    expect(holidayOf(at(2026, 2, 14))?.id).toBe('valentine');
    expect(lunarOf(at(2026, 2, 14))).toMatchObject({ month: 12, day: 27 });
  });
});

describe('holidayOf 农历', () => {
  it('2026 年 8 个农历节日日期正确', () => {
    expect(holidayOf(at(2026, 2, 16))?.id).toBe('chuxi');
    expect(holidayOf(at(2026, 2, 17))?.id).toBe('spring-festival');
    expect(holidayOf(at(2026, 3, 3))?.id).toBe('lantern');
    expect(holidayOf(at(2026, 6, 19))?.id).toBe('dragon-boat');
    expect(holidayOf(at(2026, 8, 19))?.id).toBe('qixi');
    expect(holidayOf(at(2026, 9, 25))?.id).toBe('mid-autumn');
    expect(holidayOf(at(2026, 10, 18))?.id).toBe('double-ninth');
    expect(holidayOf(at(2026, 1, 26))?.id).toBe('laba');
  });

  it('除夕与春节跨年抽查', () => {
    expect(holidayOf(at(2025, 1, 28))?.id).toBe('chuxi');
    expect(holidayOf(at(2025, 1, 29))?.id).toBe('spring-festival');
    expect(holidayOf(at(2027, 2, 5))?.id).toBe('chuxi');
    expect(holidayOf(at(2027, 2, 6))?.id).toBe('spring-festival');
  });

  it('节日当天与次日都不会连出两个徽标', () => {
    expect(holidayOf(at(2026, 2, 18))).toBeNull();
    expect(holidayOf(at(2026, 9, 26))).toBeNull();
    expect(holidayOf(at(2026, 3, 4))).toBeNull();
  });

  it('闰月不误命中：2024–2035 所有农历节日都落在非闰月', () => {
    for (let year = 2024; year <= 2035; year += 1) {
      for (let month = 1; month <= 12; month += 1) {
        for (let day = 1; day <= daysInMonth(year, month); day += 1) {
          const holiday = holidayOf(at(year, month, day));
          if (!holiday?.lunar) continue;
          const lunar = lunarOf(at(year, month, day));
          expect(lunar, `${year}-${month}-${day}`).not.toBeNull();
          expect(lunar?.isLeap).toBe(false);
        }
      }
    }
  });

  it('每年每个农历节日恰好出现一次', () => {
    const ids = HOLIDAYS.filter((holiday) => holiday.lunar || holiday.eve).map((h) => h.id);
    expect(ids.length).toBe(8);
    for (let year = 2024; year <= 2035; year += 1) {
      const hits = scanYear(year);
      for (const id of ids) {
        expect(hits.has(id), `${year} 年缺少 ${id}`).toBe(true);
      }
      expect(hits.size).toBe(ids.length);
    }
  });

  it('公历与农历撞日时公历优先（2024–2035 共两处）', () => {
    // 2031-01-01 元旦 / 腊八
    expect(holidayOf(at(2031, 1, 1))?.id).toBe('new-year');
    expect(lunarOf(at(2031, 1, 1))).toMatchObject({ month: 12, day: 8, isLeap: false });
    // 2033-02-14 情人节 / 元宵
    expect(holidayOf(at(2033, 2, 14))?.id).toBe('valentine');
    expect(lunarOf(at(2033, 2, 14))).toMatchObject({ month: 1, day: 15, isLeap: false });
  });
});

describe('lunar 工具', () => {
  it('公历步进跨月跨年', () => {
    expect(nextDay(at(2026, 12, 31))).toEqual({ year: 2027, month: 1, day: 1 });
    expect(nextDay(at(2024, 2, 28))).toEqual({ year: 2024, month: 2, day: 29 });
    expect(nextDay(at(2024, 2, 29))).toEqual({ year: 2024, month: 3, day: 1 });
    expect(nextDay(at(2026, 4, 30))).toEqual({ year: 2026, month: 5, day: 1 });
  });

  it('除夕判定只在腊月最后一天成立', () => {
    expect(isLunarNewYearEve(at(2026, 2, 16))).toBe(true);
    expect(isLunarNewYearEve(at(2025, 1, 28))).toBe(true);
    expect(isLunarNewYearEve(at(2026, 2, 17))).toBe(false);
    expect(isLunarNewYearEve(at(2026, 2, 15))).toBe(false);
    expect(isLunarNewYearEve(at(2026, 9, 25))).toBe(false);
  });

  it('超出 1900–2100 返回 null 且不抛错', () => {
    expect(lunarOf(at(1899, 12, 31))).toBeNull();
    expect(lunarOf(at(2101, 1, 1))).toBeNull();
    // 越界年没有农历节日（普通日）
    expect(holidayOf(at(1899, 12, 30))).toBeNull();
    expect(holidayOf(at(2101, 1, 2))).toBeNull();
    // 公历节日不依赖农历换算，越界年照常命中
    expect(holidayOf(at(2101, 12, 25))?.id).toBe('christmas');
  });

  it('月历页需要的农历展示字段齐全', () => {
    expect(lunarOf(at(2026, 9, 25))).toMatchObject({
      monthCn: '八月',
      dayCn: '十五',
      isLeap: false
    });
    expect(lunarOf(at(2026, 2, 16))).toMatchObject({ monthCn: '腊月', dayCn: '廿九' });
  });
});

describe('HOLIDAYS 表自检', () => {
  it('每条记录都有日期来源且格式合法', () => {
    const seenSolar = new Set<string>();
    const seenLunar = new Set<string>();
    for (const holiday of HOLIDAYS) {
      const hasDate = Boolean(holiday.dates?.length || holiday.lunar?.length || holiday.eve);
      expect(hasDate, `${holiday.id} 没有日期来源`).toBe(true);

      for (const date of holiday.dates ?? []) {
        expect(date).toMatch(/^\d{2}-\d{2}$/);
        const [month, day] = date.split('-').map(Number);
        expect(month).toBeGreaterThanOrEqual(1);
        expect(month).toBeLessThanOrEqual(12);
        expect(day).toBeGreaterThanOrEqual(1);
        expect(day).toBeLessThanOrEqual(31);
        expect(seenSolar.has(date)).toBe(false);
        seenSolar.add(date);
      }

      for (const date of holiday.lunar ?? []) {
        expect(date).toMatch(/^\d{2}-\d{2}$/);
        const [month, day] = date.split('-').map(Number);
        expect(month).toBeGreaterThanOrEqual(1);
        expect(month).toBeLessThanOrEqual(12);
        expect(day).toBeGreaterThanOrEqual(1);
        expect(day).toBeLessThanOrEqual(30);
        expect(seenLunar.has(date)).toBe(false);
        seenLunar.add(date);
      }
    }
    expect(seenSolar.size).toBe(6);
    expect(seenLunar.size).toBe(7);
  });

  it('指定的点缀形态在允许范围内', () => {
    const kinds = ['none', 'aurora', 'meteors', 'bokeh', 'wind'];
    for (const holiday of HOLIDAYS) {
      if (holiday.accent) expect(kinds).toContain(holiday.accent);
    }
  });
});

describe('冬季与节日标题', () => {
  it('冬季普通日不再默认圣诞，圣诞标题只由节日覆盖', () => {
    expect(SEASONS.winter.title).not.toContain('Christmas');
    expect(holidayOf(at(2026, 12, 25))?.heading?.title).toBe('Merry Christmas');
    expect(holidayOf(at(2026, 12, 26))).toBeNull();
  });

  it('春节使用自己的标题，不会顶着圣诞标题出现', () => {
    const springFestival = holidayOf(at(2026, 2, 17));
    expect(springFestival?.id).toBe('spring-festival');
    expect(springFestival?.heading?.title).toBe('Happy New Year');
    expect(springFestival?.heading?.sub).toBe('新春快乐');
    expect(springFestival?.heading?.title).not.toContain('Christmas');
  });

  it('元旦、除夕、跨年都有可覆盖的标题', () => {
    expect(holidayOf(at(2026, 1, 1))?.heading?.sub).toBe('新年快乐');
    expect(holidayOf(at(2026, 2, 16))?.heading?.sub).toBe('团圆守岁');
    expect(holidayOf(at(2026, 12, 31))?.heading?.sub).toBe('辞旧迎新');
  });
});
