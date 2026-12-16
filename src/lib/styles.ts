import type { CSSProperties } from 'react';

/**
 * 把 CSS 自定义属性（--enter-delay / --frame-rot / --draw-len …）安全地塞进 style。
 * React 的 CSSProperties 不含自定义属性索引，统一在这里收口。
 */
export function cssVars(vars: Record<string, string | number>): CSSProperties {
  return vars as unknown as CSSProperties;
}
