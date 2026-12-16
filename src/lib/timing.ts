import { CONFIG } from '../config';
import type { DrawOrder } from '../types';

/** 绝对时间轴 → 本幕内相对延迟 */
export function relDelay(delay: number): string {
  return `${Math.max(0, delay - CONFIG.treeBase).toFixed(2)}s`;
}

/** 按每日描线顺序把「第 index 个」换算成延迟（center-out 用于从中间向两侧生长） */
export function orderedDelay(
  index: number,
  count: number,
  order: DrawOrder,
  base: number,
  step: number
): number {
  if (order === 'reverse') return base + (count - 1 - index) * step;
  if (order === 'split') {
    const center = (count - 1) / 2;
    const ranks = Array.from({ length: count }, (_, i) => i).sort(
      (a, b) => Math.abs(a - center) - Math.abs(b - center)
    );
    return base + ranks.indexOf(index) * step;
  }
  return base + index * step;
}
