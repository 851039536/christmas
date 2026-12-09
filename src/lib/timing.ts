import { CONFIG } from '../config';

/** 绝对时间轴 → 本幕内相对延迟 */
export function relDelay(delay: number): string {
  return `${Math.max(0, delay - CONFIG.treeBase).toFixed(2)}s`;
}
