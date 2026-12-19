import { hashSeed, mulberry32, shuffle } from './random';

/**
 * 从整本相册为终章轮转选照片，最多 limit 张：
 * 当天所在日期组优先，日期组之间轮流取，未识别日期的照片最后补齐。
 * 构图、灯和吊坠的几何在 finaleScene.ts，这里只负责选哪几张。
 */
export function selectTreePhotos(
  all: readonly string[],
  byDay: ReadonlyMap<string, readonly string[]>,
  dayKey: string,
  seed: number,
  limit: number
): string[] {
  const max = Math.max(0, Math.floor(limit));
  if (max <= 0) return [];

  const pool: string[] = [];
  const seen = new Set<string>();
  for (const src of all) {
    if (typeof src !== 'string' || !src || seen.has(src)) continue;
    seen.add(src);
    pool.push(src);
  }
  if (!pool.length) return [];

  const keys = [...byDay.keys()].sort();
  const groups: string[][] = [];
  const grouped = new Set<string>();

  // 从当天或之后最近的一个有照片日期开始，再循环到更早的日期
  let start = keys.findIndex((key) => key >= dayKey);
  if (start < 0) start = 0;
  const orderedKeys = [...keys.slice(start), ...keys.slice(0, start)];
  const selectSalt = 0x51ed270b;

  for (const key of orderedKeys) {
    const items: string[] = [];
    for (const src of byDay.get(key) ?? []) {
      if (!seen.has(src) || grouped.has(src)) continue;
      grouped.add(src);
      items.push(src);
    }
    if (!items.length) continue;
    let h = 0x811c9dc5;
    for (let i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    const rng = mulberry32(hashSeed(seed ^ selectSalt ^ (h >>> 0)));
    groups.push(shuffle(rng, items));
  }

  const undated = pool.filter((src) => !grouped.has(src));
  if (undated.length) {
    const rng = mulberry32(hashSeed(seed ^ selectSalt ^ 0x9e3779b9));
    groups.push(shuffle(rng, undated));
  }

  const result: string[] = [];
  const cursors = groups.map(() => 0);
  let progressed = true;
  while (result.length < max && progressed) {
    progressed = false;
    for (let i = 0; i < groups.length && result.length < max; i++) {
      const group = groups[i];
      const cursor = cursors[i];
      if (cursor >= group.length) continue;
      result.push(group[cursor]);
      cursors[i] = cursor + 1;
      progressed = true;
    }
  }
  return result;
}
