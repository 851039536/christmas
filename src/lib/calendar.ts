import type { DayInfo, Season } from '../types';

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'] as const;

/** 两位补零，photos / 插件 / 组件统一从这里取 */
export const pad2 = (n: number): string => (n < 10 ? `0${n}` : String(n));

/** 日期种子：年月日拼成一个确定性整数，全天内容都由它派生 */
export function seedOf(year: number, month: number, day: number): number {
  return year * 10000 + month * 100 + day;
}

/** 气象季节：春 3–5、夏 6–8、秋 9–11、冬 12–2 */
export function seasonOf(month: number): Season {
  if (month === 12 || month <= 2) return 'winter';
  if (month <= 5) return 'spring';
  if (month <= 8) return 'summer';
  return 'autumn';
}

export function dayKeyOf(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** 严格解析 YYYY-MM-DD（回读校验，拒绝 2026-02-30）；非法返回 null */
export function parseDayKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

export function dayInfo(date: Date = new Date()): DayInfo {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return {
    year,
    month,
    day,
    weekday: WEEKDAYS[date.getDay()],
    season: seasonOf(month),
    seed: seedOf(year, month, day),
    key: dayKeyOf(date)
  };
}

/** 支持 ?date=YYYY-MM-DD 预览指定日期；非法值回落到今天 */
export function parseDateParam(search: string): Date {
  const raw = new URLSearchParams(search).get('date');
  if (!raw) return new Date();
  return parseDayKey(raw) ?? new Date();
}

export function formatDay(day: DayInfo): string {  return `${day.year}年${day.month}月${day.day}日 · ${day.weekday}`;
}

export interface YearMonth {
  year: number;
  /** 1–12 */
  month: number;
}

export function monthKeyOf(year: number, month: number): string {
  return `${year}-${pad2(month)}`;
}

export function parseMonthKey(key: string): YearMonth | null {
  const match = /^(\d{4})-(\d{2})$/.exec(key.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

export function shiftMonth({ year, month }: YearMonth, delta: number): YearMonth {
  const date = new Date(year, month - 1 + delta, 1);
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

export interface MonthDay {
  key: string;
  day: number;
}

/** 月历格子：首日星期偏移与当月每一天 */
export function monthDays({ year, month }: YearMonth): {
  firstWeekday: number;
  days: MonthDay[];
} {
  const total = new Date(year, month, 0).getDate();
  const days: MonthDay[] = [];
  for (let day = 1; day <= total; day++) {
    days.push({ key: dayKeyOf(new Date(year, month - 1, day)), day });
  }
  return { firstWeekday: new Date(year, month - 1, 1).getDay(), days };
}
