import manifest from '../generated/photos.json';
import type { PhotoMeta, PhotoSource } from '../types';
import { groupPhotosByDay } from './photoDates';

const SOURCES: readonly PhotoSource[] = ['exif', 'filename', 'mtime', 'manual', 'none'];

function readItems(): PhotoMeta[] {
  const raw = (manifest as { items?: unknown }).items;
  if (!Array.isArray(raw)) return [];
  const items: PhotoMeta[] = [];
  for (const value of raw) {
    if (!value || typeof value !== 'object') continue;
    const item = value as Record<string, unknown>;
    if (typeof item.src !== 'string') continue;
    const takenAt = typeof item.takenAt === 'string' ? item.takenAt : null;
    const source = SOURCES.find((name) => name === item.source) ?? 'none';
    items.push({ src: item.src, takenAt, source });
  }
  return items;
}

const files = (manifest as { files?: unknown }).files;

/** 构建时由 vite-plugin-photos 扫描 public/photos 生成 */
export const STATIC_PHOTOS: string[] = Array.isArray(files)
  ? files.filter((item): item is string => typeof item === 'string')
  : [];

/** 照片元数据索引（src → 拍摄日期与来源） */
export const PHOTO_META: Map<string, PhotoMeta> = new Map(
  readItems()
    .filter((item) => STATIC_PHOTOS.includes(item.src))
    .map((item) => [item.src, item] as const)
);

for (const src of STATIC_PHOTOS) {
  if (!PHOTO_META.has(src)) PHOTO_META.set(src, { src, takenAt: null, source: 'none' });
}

/** 拍摄日期 → 当天照片列表 */
export const PHOTO_BY_DAY: Map<string, string[]> = groupPhotosByDay([...PHOTO_META.values()]);

export function photosForDay(dayKey: string): string[] {
  return PHOTO_BY_DAY.get(dayKey) ?? [];
}

/** 有实拍照片的日期，升序 */
export function photoDays(): string[] {
  return [...PHOTO_BY_DAY.keys()].sort();
}

/** 有实拍照片的日期，升序；模块加载时算一次，避免每次渲染重复排序 */
export const PHOTO_DAY_LIST: readonly string[] = photoDays();
