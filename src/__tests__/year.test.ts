import { describe, expect, it } from 'vitest';
import { buildYearSummary, seasonTotals } from '../lib/year';

const BY_DAY = new Map<string, string[]>([
  ['2026-12-24', ['photos/a.jpg']],
  ['2026-12-25', ['photos/b.jpg', 'photos/c.jpg', 'photos/d.jpg']],
  ['2026-03-05', ['photos/e.jpg', 'photos/f.jpg']],
  ['2026-03-15', ['photos/g.jpg']],
  ['2026-07-04', ['photos/h.jpg']]
]);

describe('buildYearSummary', () => {
  it('空数据时仍有十二个月、所有统计为 0、没有最活跃月份', () => {
    const summary = buildYearSummary(2026, new Map());
    expect(summary.year).toBe(2026);
    expect(summary.months).toHaveLength(12);
    expect(summary.months.map((month) => month.month)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12
    ]);
    expect(summary.totalPhotos).toBe(0);
    expect(summary.photoDays).toBe(0);
    expect(summary.monthsWithPhotos).toBe(0);
    expect(summary.busiestMonth).toBeNull();
    expect(summary.months.every((month) => month.photos === 0 && month.photoDays === 0)).toBe(true);
  });

  it('按天汇总照片数、有照片天数与最活跃月份', () => {
    const summary = buildYearSummary(2026, BY_DAY);
    expect(summary.totalPhotos).toBe(8);
    expect(summary.photoDays).toBe(5);
    expect(summary.monthsWithPhotos).toBe(3);
    expect(summary.busiestMonth).toBe(12);

    const december = summary.months[11];
    expect(december.monthKey).toBe('2026-12');
    expect(december.season).toBe('winter');
    expect(december.daysInMonth).toBe(31);
    expect(december.photos).toBe(4);
    expect(december.photoDays).toBe(2);
    expect(december.cells).toHaveLength(31);
    expect(december.cells[23]).toMatchObject({ day: 24, count: 1 });
    expect(december.cells[24]).toMatchObject({ day: 25, count: 3, holiday: '圣诞' });
    expect(december.cells[0]).toMatchObject({ day: 1, count: 0 });

    const march = summary.months[2];
    expect(march.season).toBe('spring');
    expect(march.photos).toBe(3);
    expect(march.photoDays).toBe(2);

    const july = summary.months[6];
    expect(july.season).toBe('summer');
    expect(july.photos).toBe(1);

    // 没有照片的月份为空，且没有“最多”月份标记
    expect(summary.months[0].photos).toBe(0);
    expect(summary.months[0].cells.every((cell) => cell.count === 0)).toBe(true);
  });

  it('闰年二月有 29 天，平年 28 天', () => {
    const leap = buildYearSummary(2024, new Map());
    const common = buildYearSummary(2026, new Map());
    expect(leap.months[1].daysInMonth).toBe(29);
    expect(leap.months[1].cells).toHaveLength(29);
    expect(common.months[1].daysInMonth).toBe(28);
    expect(common.months[1].cells).toHaveLength(28);
  });

  it('并列最多时取较早的月份', () => {
    const tie = new Map<string, string[]>([
      ['2026-05-01', ['a']],
      ['2026-10-01', ['b']]
    ]);
    expect(buildYearSummary(2026, tie).busiestMonth).toBe(5);
  });

  it('月份季节归属正确：春 3–5、夏 6–8、秋 9–11、冬 12–2', () => {
    const summary = buildYearSummary(2026, new Map());
    const seasons = summary.months.map((month) => month.season);
    expect(seasons).toEqual([
      'winter',
      'winter',
      'spring',
      'spring',
      'spring',
      'summer',
      'summer',
      'summer',
      'autumn',
      'autumn',
      'autumn',
      'winter'
    ]);
  });
});

describe('seasonTotals', () => {
  it('按季节累计照片数，总和等于全年照片数', () => {
    const summary = buildYearSummary(2026, BY_DAY);
    const totals = seasonTotals(summary);
    expect(totals).toEqual({ spring: 3, summer: 1, autumn: 0, winter: 4 });
    expect(totals.spring + totals.summer + totals.autumn + totals.winter).toBe(
      summary.totalPhotos
    );
  });
});
