import { describe, expect, it } from 'vitest';
import { SEASONS } from '../config';
import {
  clampSignature,
  clampWishText,
  formatWishCard,
  nextWishText,
  photoTiltOf,
  randomWishDraft,
  SEASON_ORDER,
  WISH_SIGN_DEFAULT,
  WISH_SIGN_MAX,
  WISH_TEXT_MAX,
  wishSceneSeed,
  wishTextOf
} from '../lib/wishCard';
import type { WishDraft } from '../lib/wishCard';
import { mulberry32 } from '../lib/random';

const BASE: WishDraft = {
  season: 'spring',
  sceneId: 'spring-branch',
  photoSrc: 'photos/a.jpg',
  text: '愿你像春天一样，慢慢长高，慢慢开花。',
  signature: '小满'
};

describe('wishCard 纯逻辑', () => {
  it('字数上限截断', () => {
    const longText = '春'.repeat(120);
    expect(clampWishText(longText)).toHaveLength(WISH_TEXT_MAX);
    expect(clampWishText('短短一句')).toBe('短短一句');
    expect(clampSignature('落'.repeat(40))).toHaveLength(WISH_SIGN_MAX);
  });

  it('默认祝福语来自对应季节，轮换按预设顺序', () => {
    SEASON_ORDER.forEach((season) => {
      expect(SEASONS[season].wish).toContain(wishTextOf(season));
    });
    const first = SEASONS.spring.wish[0];
    const second = nextWishText('spring', first);
    expect(second).toBe(SEASONS.spring.wish[1]);
    expect(nextWishText('spring', second)).toBe(SEASONS.spring.wish[2]);
    expect(nextWishText('spring', SEASONS.spring.wish[2])).toBe(first);
    // 自定义文案不在预设里时回到第一句
    expect(nextWishText('spring', '我自己的祝福')).toBe(first);
  });

  it('场景种子按季节与模板稳定派生', () => {
    const a = wishSceneSeed('winter', 'winter-tree');
    expect(a).toBe(wishSceneSeed('winter', 'winter-tree'));
    expect(a).not.toBe(wishSceneSeed('winter', 'winter-snowman'));
    expect(a).not.toBe(wishSceneSeed('spring', 'spring-branch'));
    expect(Number.isFinite(a)).toBe(true);
  });

  it('配图倾角在 -4° ~ 4° 之间且稳定', () => {
    const sources = ['photos/a.jpg', 'photos/b.jpg', 'photos/2026-12-24-xmas.png', 'photos/long-name.jpg'];
    sources.forEach((src) => {
      const tilt = photoTiltOf(src);
      expect(tilt).toBeGreaterThanOrEqual(-4);
      expect(tilt).toBeLessThanOrEqual(4);
      expect(Number.isInteger(tilt)).toBe(true);
      expect(photoTiltOf(src)).toBe(tilt);
    });
  });

  it('复制文本包含落款标题、祝福语与签名，空字段有兜底', () => {
    const text = formatWishCard(BASE);
    expect(text).toContain(SEASONS.spring.wishTitle);
    expect(text).toContain(BASE.text);
    expect(text).toContain('—— 小满');

    const empty = formatWishCard({ ...BASE, text: '   ', signature: '  ' });
    expect(empty).toContain(wishTextOf('spring'));
    expect(empty).toContain(`—— ${WISH_SIGN_DEFAULT}`);
  });

  it('随机搭配换季且结果始终合法、同种子确定', () => {
    const photos = ['photos/a.jpg', 'photos/b.jpg', 'photos/c.jpg'];
    const draft = randomWishDraft(BASE, photos, mulberry32(12345));
    expect(draft.season).not.toBe(BASE.season);
    expect(SEASON_ORDER).toContain(draft.season);
    expect(SEASONS[draft.season].sceneIds).toContain(draft.sceneId);
    expect(SEASONS[draft.season].wish).toContain(draft.text);
    expect(photos).toContain(draft.photoSrc);
    expect(draft.signature).toBe(BASE.signature);
    expect(randomWishDraft(BASE, photos, mulberry32(12345))).toEqual(draft);
  });

  it('图池为空时随机搭配不配图', () => {
    const seasons = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const draft = randomWishDraft(BASE, [], mulberry32(seed));
      seasons.add(draft.season);
      expect(draft.photoSrc).toBeNull();
    }
    // 多试几次应当覆盖其余三个季节
    expect(seasons.has('summer') || seasons.has('autumn') || seasons.has('winter')).toBe(true);
    expect(seasons.has('spring')).toBe(false);
  });
});
