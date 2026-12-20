/**
 * 纯数学工具：clamp / 随机区间 / 定点舍入。
 * 这三件事原先在 background / layout / useBackgroundCanvas 各写一份，统一到这里。
 */

/** 把 value 夹在 [min, max] */
export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** 用给定随机流取 [min, max) 之间的值 */
export function rnd(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

/** 定点舍入：roundTo(0.123456, 3) → 0.123 */
export function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** 保留一位小数（装饰坐标常用精度） */
export function round1(value: number): number {
  return roundTo(value, 1);
}

/** 保留两位小数（相框旋转与延迟常用精度） */
export function round2(value: number): number {
  return roundTo(value, 2);
}
