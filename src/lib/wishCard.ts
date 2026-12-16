import { SEASONS } from '../config';
import type { SceneId, Season } from '../types';
import { hashSeed, pick } from './random';

/** 祝福卡纯逻辑：默认文案、字数限制、轮换、复制文本与随机搭配（与 React 无关） */

export const WISH_TEXT_MAX = 60;
export const WISH_SIGN_MAX = 16;
export const WISH_SIGN_DEFAULT = '四季成长相册';
export const SEASON_ORDER: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];

export interface WishDraft {
  season: Season;
  sceneId: SceneId;
  /** 配图地址；不配照片时为 null */
  photoSrc: string | null;
  text: string;
  signature: string;
}

export function clampWishText(value: string): string {
  return value.slice(0, WISH_TEXT_MAX);
}

export function clampSignature(value: string): string {
  return value.slice(0, WISH_SIGN_MAX);
}

/** 某一季的默认祝福语（rng 缺省取第一条） */
export function wishTextOf(season: Season, rng: () => number = () => 0): string {
  return pick(rng, SEASONS[season].wish);
}

/** 轮换到该季的下一句祝福语；当前文案不在预设里时回到第一句 */
export function nextWishText(season: Season, current: string): string {
  const list = SEASONS[season].wish;
  const index = list.indexOf(current);
  return list[(index + 1) % list.length] ?? list[0];
}

/** 同一季节 + 模板固定得到同一个场景参数种子，预览构图稳定 */
export function wishSceneSeed(season: Season, sceneId: SceneId): number {
  const seasonIndex = SEASON_ORDER.indexOf(season) + 1;
  const sceneIndex = SEASONS[season].sceneIds.indexOf(sceneId) + 1;
  return hashSeed(0xc0ffee ^ Math.imul(seasonIndex, 7919) ^ Math.imul(sceneIndex, 104729));
}

/** 配图的倾角（-4° ~ 4°），按图片地址稳定派生 */
export function photoTiltOf(src: string): number {
  let hash = 0;
  for (let index = 0; index < src.length; index++) {
    hash = (Math.imul(hash, 31) + src.charCodeAt(index)) >>> 0;
  }
  return (hash % 9) - 4;
}

/** 复制 / 分享用的纯文本祝福卡 */
export function formatWishCard(draft: WishDraft): string {
  const text = draft.text.trim() || wishTextOf(draft.season);
  const sign = draft.signature.trim() || WISH_SIGN_DEFAULT;
  return `${SEASONS[draft.season].wishTitle}\n${text}\n—— ${sign}`;
}

/** 随机换一套搭配：保证季节与当前不同，主景来自该季，照片来自图池（空池则不配图） */
export function randomWishDraft(
  current: WishDraft,
  photos: readonly string[],
  rng: () => number
): WishDraft {
  const others = SEASON_ORDER.filter((season) => season !== current.season);
  const season = pick(rng, others);
  const sceneId = pick(rng, SEASONS[season].sceneIds);
  const photoSrc = photos.length > 0 ? pick(rng, photos) : null;
  return {
    season,
    sceneId,
    photoSrc,
    text: pick(rng, SEASONS[season].wish),
    signature: current.signature
  };
}
