import type { PhotoMeta, Season } from '../types';
import { dayInfo, pad2, parseDayKey } from './calendar';
import { holidayOf } from './holidays';
import { PHOTO_META, STATIC_PHOTOS } from './photos';

/** 时光轴筛选：全部或某个季节（未识别日期的照片只在“全部”里出现） */
export type TimelineFilter = Season | 'all';

export interface TimelineEntry {
  src: string;
  /** YYYY-MM-DD，未识别日期时为 null */
  dayKey: string | null;
  day: number | null;
  weekday: string | null;
  season: Season | null;
  holiday: string | null;
}

export interface TimelineGroup {
  /** YYYY-MM 或 undated */
  key: string;
  year: number | null;
  /** 1–12，未定日期时为 null */
  month: number | null;
  title: string;
  season: Season | null;
  entries: TimelineEntry[];
}

/**
 * 全部照片按「年-月」分组：月份倒序（最新的在前），组内按日号倒序；
 * 没有可识别拍摄日期的照片统一放在末尾的「未定日期」组。
 */
export function buildTimeline(
  photos: readonly string[] = STATIC_PHOTOS,
  meta: ReadonlyMap<string, PhotoMeta> = PHOTO_META
): TimelineGroup[] {
  const dated = new Map<string, TimelineGroup>();
  const undated: TimelineEntry[] = [];

  for (const src of photos) {
    const takenAt = meta.get(src)?.takenAt ?? null;
    const date = takenAt ? parseDayKey(takenAt) : null;
    if (!date) {
      undated.push({
        src,
        dayKey: null,
        day: null,
        weekday: null,
        season: null,
        holiday: null
      });
      continue;
    }
    const info = dayInfo(date);
    const key = `${info.year}-${pad2(info.month)}`;
    let group = dated.get(key);
    if (!group) {
      group = {
        key,
        year: info.year,
        month: info.month,
        title: `${info.year} 年 ${info.month} 月`,
        season: info.season,
        entries: []
      };
      dated.set(key, group);
    }
    group.entries.push({
      src,
      dayKey: info.key,
      day: info.day,
      weekday: info.weekday,
      season: info.season,
      holiday: holidayOf(info)?.label ?? null
    });
  }

  const groups = [...dated.values()].sort((a, b) => b.key.localeCompare(a.key));
  groups.forEach((group) => {
    group.entries.sort(
      (a, b) => (b.dayKey ?? '').localeCompare(a.dayKey ?? '') || a.src.localeCompare(b.src)
    );
  });

  if (undated.length > 0) {
    undated.sort((a, b) => a.src.localeCompare(b.src));
    groups.push({
      key: 'undated',
      year: null,
      month: null,
      title: '未定日期',
      season: null,
      entries: undated
    });
  }
  return groups;
}

/** 按季节筛选；空月份分组会被去掉，未定日期组只在“全部”里保留 */
export function filterTimeline(
  groups: readonly TimelineGroup[],
  filter: TimelineFilter
): TimelineGroup[] {
  if (filter === 'all') return [...groups];
  return groups
    .map((group) => ({
      ...group,
      entries: group.entries.filter((entry) => entry.season === filter)
    }))
    .filter((group) => group.entries.length > 0);
}

/** 把分组摊平成灯箱可前后翻页的顺序列表 */
export function timelinePhotos(groups: readonly TimelineGroup[]): TimelineEntry[] {
  return groups.flatMap((group) => group.entries);
}

/** 按筛选项统计照片数（未定日期计入“全部”） */
export function countTimelineBySeason(
  groups: readonly TimelineGroup[]
): Record<TimelineFilter, number> {
  const counts: Record<TimelineFilter, number> = {
    all: 0,
    spring: 0,
    summer: 0,
    autumn: 0,
    winter: 0
  };
  groups.forEach((group) => {
    group.entries.forEach((entry) => {
      counts.all += 1;
      if (entry.season) counts[entry.season] += 1;
    });
  });
  return counts;
}
