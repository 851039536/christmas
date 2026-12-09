import { CONFIG } from '../config';
import type { PhotoConfig } from '../types';

export function pad(n: number): string {
  const s = String(n);
  return s.length < 2 ? `0${s}` : s;
}

/** 约定的照片列表：优先使用 photos 数组，否则按 01.jpg … 生成 */
export function photoEntries(config: PhotoConfig = CONFIG): string[] {
  if (config.photos && config.photos.length) return config.photos.slice();
  const count = Math.max(1, Math.trunc(config.photoCount));
  const list: string[] = [];
  for (let i = 1; i <= count; i++) {
    list.push(`${config.photoPath}${pad(i)}.${config.photoExt}`);
  }
  return list;
}
