import type { PhotoMeta } from '../types';

export interface PhotoPool {
  /** 本日使用的图池 */
  pool: string[];
  /** 图池是否来自当天实拍 */
  hasReal: boolean;
}

/** 按拍摄日期分组，忽略未识别日期的照片 */
export function groupPhotosByDay(items: readonly PhotoMeta[]): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const item of items) {
    if (!item.takenAt) continue;
    const list = groups.get(item.takenAt);
    if (list) list.push(item.src);
    else groups.set(item.takenAt, [item.src]);
  }
  return groups;
}

/**
 * 当天有照片就只用当天照片；没有时是否回退全部图池由调用方决定：
 * - 首页（未指定日期）可回退全池，作为「今日精选」，但必须向用户说明来源；
 * - 固定日期的单日页不回退，避免把别的日子的照片当成这一天。
 */
export function pickPhotoPool(
  dayKey: string,
  all: readonly string[],
  grouped: Map<string, string[]>,
  allowFallback = true
): PhotoPool {
  const today = grouped.get(dayKey);
  if (today && today.length > 0) return { pool: [...today], hasReal: true };
  return { pool: allowFallback ? [...all] : [], hasReal: false };
}

/**
 * 在升序日期数组里找相邻的有照片日期。
 * 命中时取 index + delta；未命中时向前取最后一个更早的、向后取第一个更晚的（插入点两侧）。
 * 越界返回 null。日期是补零 YYYY-MM-DD，字符串字典序即日期序。
 */
export function stepPhotoDay(
  dayKey: string,
  days: readonly string[],
  delta: -1 | 1
): string | null {
  if (!days.length) return null;

  const index = days.indexOf(dayKey);
  if (index >= 0) {
    const target = index + delta;
    return target >= 0 && target < days.length ? days[target] : null;
  }

  if (delta < 0) {
    for (let i = days.length - 1; i >= 0; i--) {
      if (days[i] < dayKey) return days[i];
    }
    return null;
  }
  for (let i = 0; i < days.length; i++) {
    if (days[i] > dayKey) return days[i];
  }
  return null;
}
