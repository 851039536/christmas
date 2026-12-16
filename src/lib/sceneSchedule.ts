import { SEASONS } from '../config';
import type { DayInfo, SceneId, SceneRef, Season } from '../types';
import { holidayOf } from './holidays';
import { hashSeed, mulberry32, shuffle } from './random';

/** 主景参数随机流盐值：与照片、布局、祝词完全独立 */
const SCENE_SALT = 0x51c3e5;

/** 每季独立盐值，避免同一天序号在不同季节洗出相同排列 */
const SEASON_SALT: Record<Season, number> = {
  spring: 0x11a3,
  summer: 0x22b7,
  autumn: 0x33c9,
  winter: 0x44db
};

const DAY_MS = 86_400_000;

/** 季节起始日：春 3/1、夏 6/1、秋 9/1、冬 12/1（1、2 月属于上一年 12 月开始的冬季） */
function seasonStart(day: DayInfo): { year: number; month: number } {
  if (day.season === 'spring') return { year: day.year, month: 3 };
  if (day.season === 'summer') return { year: day.year, month: 6 };
  if (day.season === 'autumn') return { year: day.year, month: 9 };
  return day.month === 12
    ? { year: day.year, month: 12 }
    : { year: day.year - 1, month: 12 };
}

/** 季节内第几天（从 0 开始），用 UTC 计算避免夏令时造成的小时偏差 */
export function seasonOrdinal(day: DayInfo): number {
  const start = seasonStart(day);
  const startMs = Date.UTC(start.year, start.month - 1, 1);
  const dayMs = Date.UTC(day.year, day.month - 1, day.day);
  return Math.round((dayMs - startMs) / DAY_MS);
}

function utcDateParts(ms: number): { year: number; month: number; day: number } {
  const date = new Date(ms);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate()
  };
}

/**
 * 季节内模板轮换：每 N 天一组，组内洗牌后各用一次；若组首与前一天相同则整体左移一位，
 * 保证相邻两天模板不同（含分组边界）。同一天永远得到同一结果。
 */
function scheduledSceneId(day: DayInfo, ids: readonly SceneId[]): SceneId {
  const count = ids.length;
  const ordinal = seasonOrdinal(day);
  const block = Math.floor(ordinal / count);
  const position = ordinal % count;
  const start = seasonStart(day);
  const startMs = Date.UTC(start.year, start.month - 1, 1);
  const salt = SEASON_SALT[day.season];

  let previousLast: SceneId | null = null;
  let chosen = ids[0];

  for (let index = 0; index <= block; index++) {
    const parts = utcDateParts(startMs + index * count * DAY_MS);
    const blockSeed = parts.year * 10000 + parts.month * 100 + parts.day;
    const rng = mulberry32(hashSeed(blockSeed ^ salt));
    let order = shuffle(rng, ids);
    if (previousLast !== null && order[0] === previousLast) {
      order = [...order.slice(1), order[0]];
    }
    if (index === block) chosen = order[position];
    previousLast = order[order.length - 1];
  }

  return chosen;
}

/** 主景参数种子：由日期确定性派生，同一天同参数 */
export function sceneSeedOf(day: DayInfo): number {
  return hashSeed(day.seed ^ SCENE_SALT);
}

/**
 * 当日主景：先按季节轮换取模板，节日（平安夜/圣诞/万圣夜）可覆盖为固定主景。
 * 模板与参数都只依赖日期，不读写任何持久化状态。
 */
export function sceneForDay(day: DayInfo): SceneRef {
  const holiday = holidayOf(day);
  const fallback = scheduledSceneId(day, SEASONS[day.season].sceneIds);
  return {
    id: holiday?.sceneId ?? fallback,
    seed: sceneSeedOf(day)
  };
}
