import { SEASONS } from '../config';
import type { AnimPreset, DayInfo, DayPlan, EnterDir, LayoutVariant } from '../types';
import { holidayOf } from './holidays';
import { mulberry32, pick, sample } from './random';
import { sceneForDay } from './sceneSchedule';

/** 照片抽取与动画的独立随机流，避免与主景变体互相影响 */
const PHOTO_SALT = 0x2b3c4d;

/** 页内轮换的随机流偏移 */
const WAVE_SALT = 0x9e3779b1;

const LAYOUTS_BY_COUNT: Record<number, LayoutVariant[]> = {
  1: ['hero-left', 'hero-right', 'scatter'],
  2: ['duo-split', 'duo-stack', 'scatter'],
  3: ['triptych-arc', 'filmstrip', 'scatter']
};

const ENTERS: EnterDir[] = ['left', 'right', 'up', 'down', 'scale'];

function buildAnim(rng: () => number): AnimPreset {
  return {
    titleStep: Number((0.02 + rng() * 0.04).toFixed(3)),
    enter: pick(rng, ENTERS),
    stagger: Number((0.12 + rng() * 0.16).toFixed(2)),
    floatDur: Number((7 + rng() * 4).toFixed(1)),
    floatAmp: Number((3 + rng() * 4).toFixed(1)),
    tilt: Number((2 + rng() * 5).toFixed(1)),
    drawOrder: pick(rng, ['forward', 'reverse', 'split'] as const)
  };
}

/**
 * 日期 + 图池 → 当天这一页的全部内容。
 * 同一天、同一图池的结果完全一致；换一天则主景、布局、抽图与动画都会重新组合。
 */
export function buildDayPlan(day: DayInfo, pool: readonly string[]): DayPlan {
  const theme = SEASONS[day.season];
  const root = mulberry32(day.seed);
  // 保留原先主景抽样占用的第一个随机位，祝词的随机序列不因主景改造而变化
  root();
  // 节日当天优先使用节日祝词；照片走独立随机流
  const holiday = holidayOf(day);
  const wish = holiday?.wish ?? pick(root, theme.wish);
  const scene = sceneForDay(day);

  const rng = mulberry32(day.seed ^ PHOTO_SALT);
  const max = Math.min(3, pool.length);
  const count = max === 0 ? 0 : 1 + Math.floor(rng() * max);
  const layout = pick(rng, LAYOUTS_BY_COUNT[count] ?? ['scatter']);
  const photos = sample(rng, pool, count);
  const anim = buildAnim(rng);

  return { day, season: day.season, scene, wish, photos, layout, anim };
}

/**
 * 页内照片轮换：第 wave 轮用同一天的种子另开一路随机流重新抽图。
 * 张数保持不变，所以 layoutPhotos 算好的位置、尺寸与外框继续有效；
 * 图池不足或 wave 为 0 时原样返回当天首轮的抽图结果。
 */
export function wavePhotos(
  plan: DayPlan,
  pool: readonly string[],
  wave: number
): string[] {
  const count = plan.photos.length;
  if (wave <= 0 || count === 0 || pool.length <= count) return plan.photos;
  const rng = mulberry32(plan.day.seed ^ PHOTO_SALT ^ (wave * WAVE_SALT));
  return sample(rng, pool, count);
}
