import { SEASONS } from '../config';
import type { AccentKind, Season } from '../types';
import { clamp, roundTo } from './math';
import { hashSeed, mulberry32 } from './random';

/**
 * 每日背景配方：由日期种子生成一组受控参数，
 * 让同一天的纸面色调、粒子密度、风向与地平线保持稳定，次日明显变化。
 */
export interface BackgroundRecipe {
  /** -1..1 纸面提亮 / 压暗 */
  light: number;
  /** -1..1 冷暖偏移 */
  warm: number;
  /** 0..1 暗角强度 */
  vignette: number;
  /** 24..46 渐变中心（%） */
  skyY: number;
  /** 0.78..1.28 星星 / 微尘 / 粒子数量倍率 */
  density: number;
  /** 0.86..1.18 下落 / 漂移速度倍率 */
  speed: number;
  /** -1..1 横向风向 */
  wind: number;
  /** 0.65..1.4 地平线起伏倍率 */
  horizon: number;
  /** 0.82..1.32 星星闪烁速率 */
  twinkle: number;
  /** -1..1 冬季光环水平偏移 */
  haloShift: number;
  /** 0.8..1.25 主景持续动画的每日节奏倍率 */
  ambient: number;
}

/** 与 useBackgroundCanvas 中的粒子盐区分开，避免纸面色调与粒子排列同步 */
export const SEASON_SALT: Record<Season, number> = {
  spring: 0x1f3a5c,
  summer: 0x2e6b7d,
  autumn: 0x3c7a4e,
  winter: 0x4d8b6f
};

/** 点缀层独立盐：换形态不能牵动纸面色调与粒子排列 */
export const ACCENT_SALT = 0x7f4a7c15;

export function backgroundRecipe(seed: number, season: Season): BackgroundRecipe {
  const rng = mulberry32(hashSeed(seed ^ SEASON_SALT[season] ^ 0x9e3779b));
  const range = (min: number, max: number): number => roundTo(min + rng() * (max - min), 3);

  return {
    light: range(-1, 1),
    warm: range(-1, 1),
    vignette: range(0.15, 0.75),
    skyY: range(24, 46),
    density: range(0.78, 1.28),
    speed: range(0.86, 1.18),
    wind: range(-1, 1),
    horizon: range(0.65, 1.4),
    twinkle: range(0.82, 1.32),
    haloShift: range(-1, 1),
    ambient: range(0.8, 1.25)
  };
}

/** 把配方写成 CSS 变量，供 body 的多层渐变与主景持续动画读取 */
export function recipeStyle(recipe: BackgroundRecipe): Record<string, string> {
  return {
    '--day-light': String(clamp(recipe.light, -1, 1)),
    '--day-warm': String(clamp(recipe.warm, -1, 1)),
    '--day-vignette': String(clamp(recipe.vignette, 0, 1)),
    '--day-sky-y': `${clamp(recipe.skyY, 24, 46)}%`,
    '--day-ambient': String(clamp(recipe.ambient, 0.8, 1.25))
  };
}

/** 每日点缀层：从当季候选里挑一个，同一天稳定、隔天可能换一种形态 */
export function pickAccent(seed: number, season: Season): AccentKind {
  const candidates = SEASONS[season].accents;
  if (!candidates.length) return 'none';
  const rng = mulberry32(hashSeed(seed ^ ACCENT_SALT ^ 0x85ebca6b));
  const index = Math.min(candidates.length - 1, Math.floor(rng() * candidates.length));
  return candidates[index];
}
