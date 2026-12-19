import { SEASONS } from '../config';
import type { AccentKind, FlurryFlake, Particle, Season } from '../types';
import { clamp, roundTo } from './math';
import { hashSeed, mulberry32 } from './random';

const TAU = Math.PI * 2;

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

/** 冬季落雪的景深层：0 远（圆点）/ 1 中（小六出线描）/ 2 近（大六出带分叉） */
export type SnowLayer = 0 | 1 | 2;

export interface SnowLayerSpec {
  layer: SnowLayer;
  /** 按视口宽度取目标数量：clamp(round(width / span), min, max) */
  span: number;
  min: number;
  max: number;
  rMin: number;
  rMax: number;
  vyMin: number;
  vyMax: number;
  swayMin: number;
  swayMax: number;
  swaySpeedMin: number;
  swaySpeedMax: number;
  alphaMin: number;
  alphaMax: number;
  spinMin: number;
  spinMax: number;
  /** 横向风系数：越近越吃风 */
  windFactor: number;
}

/**
 * 三层雪的参数：远层小而慢、近层大而快且更透，靠速度 / 半径 / 透明度差拉开景深。
 * 配色不在这里写死，由 SEASONS.winter.canvas 的 particle / particleAlt / dust 决定。
 */
export const SNOW_LAYERS: readonly SnowLayerSpec[] = [
  {
    layer: 0,
    span: 70,
    min: 6,
    max: 24,
    rMin: 0.9,
    rMax: 1.8,
    vyMin: 10,
    vyMax: 20,
    swayMin: 3,
    swayMax: 6,
    swaySpeedMin: 0.42,
    swaySpeedMax: 0.78,
    alphaMin: 0.3,
    alphaMax: 0.46,
    spinMin: 0,
    spinMax: 0,
    windFactor: 0.5
  },
  {
    layer: 1,
    span: 160,
    min: 3,
    max: 10,
    rMin: 2.2,
    rMax: 3.4,
    vyMin: 18,
    vyMax: 30,
    swayMin: 5,
    swayMax: 9,
    swaySpeedMin: 0.5,
    swaySpeedMax: 0.9,
    alphaMin: 0.34,
    alphaMax: 0.48,
    spinMin: 0.2,
    spinMax: 0.5,
    windFactor: 0.8
  },
  {
    layer: 2,
    span: 320,
    min: 2,
    max: 5,
    rMin: 4.2,
    rMax: 6,
    vyMin: 32,
    vyMax: 46,
    swayMin: 8,
    swayMax: 13,
    swaySpeedMin: 0.38,
    swaySpeedMax: 0.66,
    alphaMin: 0.26,
    alphaMax: 0.38,
    spinMin: 0.12,
    spinMax: 0.35,
    windFactor: 1.2
  }
];

/** 单层雪花数量：随视口宽度增长并受上下限约束，再乘每日密度倍率 */
export function snowLayerCount(layer: SnowLayer, width: number, density: number): number {
  const spec = SNOW_LAYERS[layer];
  return Math.round(clamp(Math.round(width / spec.span), spec.min, spec.max) * density);
}

export interface SnowParticleInput {
  width: number;
  height: number;
  density: number;
  speed: number;
  wind: number;
  rng: () => number;
}

/**
 * 生成一整屏冬季落雪：顺序固定为远 → 中 → 近，色号在每层内交替，
 * 入场时间按序号在整个数组里均匀铺开，避免末片雪花等太久。
 */
export function createSnowParticles({
  width,
  height,
  density,
  speed,
  wind,
  rng
}: SnowParticleInput): Particle[] {
  const rnd = (min: number, max: number): number => min + rng() * (max - min);
  const layers = SNOW_LAYERS.map((spec) => ({
    spec,
    count: snowLayerCount(spec.layer, width, density)
  }));
  const total = layers.reduce((sum, item) => sum + item.count, 0);
  const particles: Particle[] = [];
  let order = 0;

  for (const { spec, count } of layers) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x: rnd(0, width),
        y: rnd(-height * 0.2, height * 0.9),
        r: rnd(spec.rMin, spec.rMax),
        vy: rnd(spec.vyMin, spec.vyMax) * speed,
        vx: rnd(-2.5, 2.5) * speed + wind * 4 * spec.windFactor,
        a: rnd(spec.alphaMin, spec.alphaMax),
        ph: rnd(0, TAU),
        rot: rnd(0, TAU),
        spin: rnd(spec.spinMin, spec.spinMax),
        at: 1.5 + (order / Math.max(1, total)) * 2.4,
        kind: 'snow',
        layer: spec.layer,
        tone: i % 2 === 0 ? 0 : 1,
        sway: rnd(spec.swayMin, spec.swayMax) * speed,
        swaySpeed: rnd(spec.swaySpeedMin, spec.swaySpeedMax)
      });
      order++;
    }
  }
  return particles;
}

/** 阵风开始前的静默时长（秒） */
export const FLURRY_LEAD = 2;

/** 阵雪循环周期（秒）：视口越宽雪片横掠越久，周期随之拉长，保证每阵结束才起下一阵 */
export function flurryPeriod(width: number): number {
  return 8 + clamp(width / 240, 2, 12);
}

export interface FlurryInput {
  width: number;
  height: number;
  density: number;
  speed: number;
  rng: () => number;
}

/**
 * 一阵斜风雪：整阵同向，同一波里错峰出发，从视口一侧横掠到另一侧。
 * 数量随宽度与每日密度变化；约四成半画成小六出线描雪花，其余是暖茶灰小圆点。
 */
export function createFlurryFlakes({
  width,
  height,
  density,
  speed,
  rng
}: FlurryInput): FlurryFlake[] {
  const rnd = (min: number, max: number): number => min + rng() * (max - min);
  const dir = rng() < 0.5 ? 1 : -1;
  const count = Math.round(clamp(width / 42, 16, 44) * density);
  const flakes: FlurryFlake[] = [];
  for (let i = 0; i < count; i++) {
    const line = rng() < 0.45;
    const vx = dir * rnd(340, 420) * speed;
    flakes.push({
      x: dir > 0 ? -30 - rng() * 140 : width + 30 + rng() * 140,
      y: height * rnd(0.06, 0.62),
      r: line ? rnd(2.2, 3.6) : rnd(1, 2.2),
      vx,
      vy: rnd(70, 130) * speed,
      sway: rnd(8, 18),
      ph: rng() * TAU,
      spin: line ? rnd(0.6, 1.6) : 0,
      rot: rng() * TAU,
      a: line ? rnd(0.4, 0.55) : rnd(0.4, 0.56),
      delay: rng() * 0.5,
      life: (width + 300) / Math.abs(vx),
      layer: line ? 1 : 0,
      tone: i % 2 === 0 ? 0 : 1
    });
  }
  return flakes;
}
