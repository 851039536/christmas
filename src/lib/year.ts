import type { Season } from '../types';
import { monthDays, monthKeyOf, seasonOf } from './calendar';
import { holidayOf } from './holidays';
import { PHOTO_BY_DAY } from './photos';

export interface YearDayCell {
  day: number;
  /** 当天实拍张数 */
  count: number;
  /** 当天命中的节日名，无节日为 null */
  holiday: string | null;
}

export interface YearMonthSummary {
  /** 1–12 */
  month: number;
  /** YYYY-MM */
  monthKey: string;
  season: Season;
  daysInMonth: number;
  photos: number;
  /** 有实拍的天数 */
  photoDays: number;
  cells: YearDayCell[];
}

export interface YearSummary {
  year: number;
  totalPhotos: number;
  photoDays: number;
  monthsWithPhotos: number;
  /** 照片最多的月份（1–12）；整年没有照片时为 null；并列时取较早的月份 */
  busiestMonth: number | null;
  months: YearMonthSummary[];
}

/** 汇总某一年的十二个月：每天的照片数、节日与月度 / 年度统计（纯函数） */
export function buildYearSummary(
  year: number,
  byDay: ReadonlyMap<string, string[]> = PHOTO_BY_DAY
): YearSummary {
  const months: YearMonthSummary[] = [];
  let totalPhotos = 0;
  let photoDays = 0;
  let monthsWithPhotos = 0;
  let busiestMonth: number | null = null;
  let busiestPhotos = 0;

  for (let month = 1; month <= 12; month++) {
    const { days } = monthDays({ year, month });
    const cells: YearDayCell[] = days.map(({ day, key }) => ({
      day,
      count: byDay.get(key)?.length ?? 0,
      holiday: holidayOf({ year, month, day })?.label ?? null
    }));
    const photos = cells.reduce((sum, cell) => sum + cell.count, 0);
    const photoDaysInMonth = cells.filter((cell) => cell.count > 0).length;
    totalPhotos += photos;
    photoDays += photoDaysInMonth;
    if (photos > 0) monthsWithPhotos += 1;
    if (photos > busiestPhotos) {
      busiestPhotos = photos;
      busiestMonth = month;
    }
    months.push({
      month,
      monthKey: monthKeyOf(year, month),
      season: seasonOf(month),
      daysInMonth: cells.length,
      photos,
      photoDays: photoDaysInMonth,
      cells
    });
  }

  return {
    year,
    totalPhotos,
    photoDays,
    monthsWithPhotos,
    busiestMonth,
    months
  };
}

/** 按季节汇总一年的照片数，供季节分布条形图使用 */
export function seasonTotals(summary: YearSummary): Record<Season, number> {
  const totals: Record<Season, number> = { spring: 0, summer: 0, autumn: 0, winter: 0 };
  summary.months.forEach((month) => {
    totals[month.season] += month.photos;
  });
  return totals;
}
