import solarLunar from 'solarlunar';

/** 只保留年月日，避免调用方各自处理 Date 的时区问题 */
export interface DateParts {
  year: number;
  month: number;
  day: number;
}

/** 农历日期，只暴露节日解析与页眉小字需要的字段 */
export interface LunarDay {
  month: number;
  day: number;
  isLeap: boolean;
  monthCn: string;
  dayCn: string;
  animal: string;
  term: string;
}

const MIN_YEAR = 1900;
const MAX_YEAR = 2100;

/**
 * 公历 → 农历。solarlunar 覆盖 1900–2100，超出范围返回 -1，
 * 这里统一转成 null，公历节日与页面本身不受影响。
 */
export function lunarOf(date: DateParts): LunarDay | null {
  const { year, month, day } = date;
  if (year < MIN_YEAR || year > MAX_YEAR) return null;

  try {
    const result = solarLunar.solar2lunar(year, month, day);
    if (result === -1) return null;
    if (!Number.isFinite(result.lMonth) || !Number.isFinite(result.lDay)) return null;
    return {
      month: result.lMonth,
      day: result.lDay,
      isLeap: result.isLeap,
      monthCn: result.monthCn,
      dayCn: result.dayCn,
      animal: result.animal,
      term: result.term
    };
  } catch {
    return null;
  }
}

/** 用 UTC 步进，跨月跨年不会受本地时区影响 */
export function nextDay({ year, month, day }: DateParts): DateParts {
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
}

/**
 * 除夕：腊月的最后一天（廿九或三十），用「次日为正月初一」判定，
 * 不写死 12-30；闰月一律不命中。
 */
export function isLunarNewYearEve(date: DateParts): boolean {
  const today = lunarOf(date);
  if (!today || today.isLeap || today.month !== 12) return false;

  const tomorrow = lunarOf(nextDay(date));
  return Boolean(tomorrow && !tomorrow.isLeap && tomorrow.month === 1 && tomorrow.day === 1);
}
