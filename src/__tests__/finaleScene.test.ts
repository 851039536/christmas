import { describe, expect, it } from 'vitest';
import { TREE_FINALE } from '../config';
import {
  FINALE_STAGE,
  FINALE_STAR,
  FINALE_TREE,
  fitFinaleFrame,
  isCompactFinale,
  pickOrnamentPhotoIndexes,
  planFinaleScene
} from '../lib/finaleScene';

const SEED = 20261225;
const DESKTOP: readonly (readonly [number, number])[] = [
  [1024, 600],
  [1024, 768],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
  [3440, 1440]
];
const COMPACT: readonly (readonly [number, number])[] = [
  [320, 480],
  [360, 640],
  [390, 844],
  [430, 932],
  [768, 1024],
  [844, 390]
];

describe('pickOrnamentPhotoIndexes', () => {
  it('0 张或上限为 0 时不挂；不足上限时每张只出现一次', () => {
    expect(pickOrnamentPhotoIndexes(0, 9, SEED)).toEqual([]);
    expect(pickOrnamentPhotoIndexes(5, 0, SEED)).toEqual([]);
    expect(pickOrnamentPhotoIndexes(4, 9, SEED)).toEqual([0, 1, 2, 3]);
  });

  it('多张时从整组照片均匀抽，不重复且保持顺序', () => {
    const picked = pickOrnamentPhotoIndexes(30, 9, SEED);
    expect(picked).toHaveLength(9);
    expect(new Set(picked).size).toBe(9);
    expect(picked).toEqual([...picked].sort((a, b) => a - b));
    expect(picked[0]).toBeLessThan(5);
    expect(picked[picked.length - 1]).toBeGreaterThan(25);
  });

  it('同种子稳定，不同种子在各自区间里变化', () => {
    expect(pickOrnamentPhotoIndexes(30, 9, SEED)).toEqual(pickOrnamentPhotoIndexes(30, 9, SEED));
    expect(pickOrnamentPhotoIndexes(30, 9, SEED + 1)).not.toEqual(
      pickOrnamentPhotoIndexes(30, 9, SEED)
    );
  });
});

describe('fitFinaleFrame', () => {
  it('宽屏由高度定大小：树体超过视口高度、顶星留在视口上方、树脚越出下缘', () => {
    for (const [width, height] of DESKTOP) {
      const frame = fitFinaleFrame(width, height, false);
      expect(frame.width).toBeCloseTo(frame.height * (FINALE_STAGE.width / FINALE_STAGE.height), 5);
      expect(frame.height).toBeGreaterThanOrEqual(height * 1.08);
      expect(frame.x).toBeGreaterThanOrEqual(0);
      expect(frame.x + frame.width).toBeLessThanOrEqual(width + 0.01);
      expect(frame.y + FINALE_STAGE.height * frame.scale).toBeGreaterThan(height);
      const starTop = frame.y + (FINALE_STAR.y - FINALE_STAR.radius) * frame.scale;
      expect(starTop).toBeGreaterThan(height * 0.03);
    }
  });

  it('竖屏由宽度定大小，树宽最多外扩 6%，完整树留在底栏上方；横屏矮窗仍由高度撑开', () => {
    for (const [width, height] of COMPACT) {
      const frame = fitFinaleFrame(width, height, true);
      const widthFit = (width * 1.06) / FINALE_STAGE.width;
      const heightFit = (height * (1.035 - 0.085)) / FINALE_STAGE.height;
      expect(frame.scale).toBeCloseTo(Math.min(widthFit, heightFit), 5);
      expect(frame.width).toBeLessThanOrEqual(width * 1.06 + 0.01);
      expect(frame.x).toBeGreaterThanOrEqual(-width * 0.031);
      expect(frame.x + frame.width).toBeLessThanOrEqual(width * 1.031);
      expect(frame.y + FINALE_STAGE.height * frame.scale).toBeLessThanOrEqual(height * 1.04 + 0.5);
      const starTop = frame.y + (FINALE_STAR.y - FINALE_STAR.radius) * frame.scale;
      expect(starTop).toBeGreaterThan(height * 0.06);
    }
  });

  it('判断紧凑模式：手机与很矮的窗口给较少吊坠', () => {
    expect(isCompactFinale(390, 844)).toBe(true);
    expect(isCompactFinale(844, 390)).toBe(true);
    expect(isCompactFinale(1024, 768)).toBe(false);
    expect(isCompactFinale(1440, 900)).toBe(false);
  });
});

describe('planFinaleScene', () => {
  it('桌面最多九枚、紧凑版最多五枚吊坠，受照片数量约束', () => {
    expect(
      planFinaleScene(SEED, 1440, 900, 30).photoAnchors.length
    ).toBe(TREE_FINALE.ornaments);
    expect(
      planFinaleScene(SEED, 390, 844, 30).photoAnchors.length
    ).toBe(TREE_FINALE.compactOrnaments);
    expect(planFinaleScene(SEED, 1440, 900, 3).photoAnchors).toHaveLength(3);
    expect(planFinaleScene(SEED, 390, 844, 2).photoAnchors).toHaveLength(2);
    expect(planFinaleScene(SEED, 1440, 900, 0).photoAnchors).toEqual([]);
  });

  it('每个吊坠都完整留在视口和树冠内，并且不压住顶星', () => {
    for (const [width, height] of [...DESKTOP, ...COMPACT]) {
      const plan = planFinaleScene(SEED, width, height, 30);
      for (const anchor of plan.photoAnchors) {
        expect(anchor.x - anchor.width / 2).toBeGreaterThan(0);
        expect(anchor.x + anchor.width / 2).toBeLessThan(width);
        expect(anchor.y - anchor.height / 2).toBeGreaterThan(0);
        expect(anchor.y + anchor.height / 2).toBeLessThan(height);
        const designX = (anchor.x - plan.frame.x) / plan.frame.scale;
        const designY = (anchor.y - plan.frame.y) / plan.frame.scale;
        const progress = Math.max(0, Math.min(1, (designY - 250) / 800));
        const crown = 58 + Math.pow(progress, 0.86) * FINALE_TREE.halfWidth * 0.86;
        expect(Math.abs(designX - FINALE_TREE.centerX)).toBeLessThan(crown);
        expect(
          Math.hypot(anchor.x - plan.star.x, anchor.y - plan.star.y)
        ).toBeGreaterThan(plan.star.radius * 3.4);
      }
    }
  });

  it('相框小而多样：圆、方、拱、椭圆、邮票轮换，桌面九枚里五种都出现', () => {
    const wide = planFinaleScene(SEED, 1440, 900, 30).photoAnchors;
    const compact = planFinaleScene(SEED, 390, 844, 30).photoAnchors;
    expect(new Set(wide.map((anchor) => anchor.shape))).toEqual(
      new Set(['circle', 'square', 'arch', 'oval', 'stamp'])
    );
    expect(new Set(compact.map((anchor) => anchor.shape)).size).toBe(5);
    expect(wide.filter((anchor) => anchor.shape === 'square').every((anchor) => anchor.width === anchor.height)).toBe(true);
    expect(wide.filter((anchor) => anchor.shape === 'circle').every((anchor) => anchor.width === anchor.height)).toBe(true);
    expect(wide.some((anchor) => anchor.width !== anchor.height)).toBe(true);
  });

  it('相框短边比旧尺寸放大约四分之一：1440 下短边 55–78px，1920 下长边不超过 92px', () => {
    for (const anchor of planFinaleScene(SEED, 1440, 900, 30).photoAnchors) {
      expect(Math.min(anchor.width, anchor.height)).toBeGreaterThanOrEqual(55);
      expect(Math.max(anchor.width, anchor.height)).toBeLessThanOrEqual(78);
    }
    for (const anchor of planFinaleScene(SEED, 1920, 1080, 30).photoAnchors) {
      expect(Math.min(anchor.width, anchor.height)).toBeGreaterThanOrEqual(64);
      expect(Math.max(anchor.width, anchor.height)).toBeLessThanOrEqual(92);
    }
    const compact = planFinaleScene(SEED, 390, 844, 30).photoAnchors.map((anchor) =>
      Math.max(anchor.width, anchor.height)
    );
    expect(Math.max(...compact)).toBeGreaterThanOrEqual(59);
    expect(Math.max(...compact)).toBeLessThanOrEqual(62);
  });

  it('同一棵树上相邻的吊坠不相交，所有照片下标不重复', () => {
    for (const [width, height] of [...DESKTOP, ...COMPACT]) {
      const anchors = planFinaleScene(SEED, width, height, 30).photoAnchors;
      expect(new Set(anchors.map((anchor) => anchor.photoIndex)).size).toBe(anchors.length);
      for (let i = 0; i < anchors.length; i++) {
        for (let j = i + 1; j < anchors.length; j++) {
          const a = anchors[i];
          const b = anchors[j];
          const gapX = Math.abs(a.x - b.x) - (a.width + b.width) / 2;
          const gapY = Math.abs(a.y - b.y) - (a.height + b.height) / 2;
          expect(Math.max(gapX, gapY)).toBeGreaterThan(0);
        }
      }
    }
  });

  it('种子决定灯、倾角和轻微落位；同种子完全稳定', () => {
    const a = planFinaleScene(SEED, 1440, 900, 30);
    const b = planFinaleScene(SEED, 1440, 900, 30);
    const c = planFinaleScene(SEED + 1, 1440, 900, 30);
    expect(a).toEqual(b);
    expect(a.star).toEqual(c.star);
    expect(a.lights).not.toEqual(c.lights);
    expect(a.photoAnchors).not.toEqual(c.photoAnchors);
  });

  it('桌面二十四枚、紧凑版十二枚动态挂饰：星、球、铃、水滴、雪花五种都有', () => {
    const wide = planFinaleScene(SEED, 1440, 900, 30).hangingOrnaments;
    const compact = planFinaleScene(SEED, 390, 844, 30).hangingOrnaments;
    expect(wide).toHaveLength(24);
    expect(compact).toHaveLength(12);
    expect(new Set(wide.map((item) => item.kind))).toEqual(
      new Set(['star', 'bauble', 'bell', 'drop', 'snow'])
    );
    expect(new Set(wide.map((item) => item.tone)).size).toBe(4);
    expect(wide.filter((item) => item.size >= 15).length).toBeGreaterThanOrEqual(4);
    expect(wide.filter((item) => item.size <= 9.7).length).toBeGreaterThanOrEqual(10);
    expect(Math.max(...wide.map((item) => item.amplitude))).toBeGreaterThanOrEqual(15);
    expect(Math.min(...wide.map((item) => item.amplitude))).toBeLessThanOrEqual(11);
    for (const item of wide) {
      expect(item.x).toBeGreaterThan(0);
      expect(item.x).toBeLessThan(FINALE_STAGE.width);
      expect(item.y).toBeGreaterThan(FINALE_TREE.topY);
      expect(item.y).toBeLessThan(FINALE_TREE.bottomY);
      expect(item.thread).toBeGreaterThanOrEqual(20);
      expect(item.thread).toBeLessThanOrEqual(44);
      expect(item.size).toBeGreaterThan(5);
      expect(item.size).toBeLessThanOrEqual(19);
      expect(item.speed).toBeGreaterThan(0.8);
      expect(item.pattern).toBeGreaterThanOrEqual(0);
      expect(item.pattern).toBeLessThanOrEqual(2);
    }
    expect(planFinaleScene(SEED, 1440, 900, 30).hangingOrnaments).toEqual(wide);
    expect(planFinaleScene(SEED + 1, 1440, 900, 30).hangingOrnaments).not.toEqual(wide);
  });

  it('灯串数量足够、坐标留在树冠范围，灯芯大小合理', () => {
    const wide = planFinaleScene(SEED, 1440, 900, 30);
    const compact = planFinaleScene(SEED, 390, 844, 30);
    expect(wide.lights.length).toBeGreaterThanOrEqual(50);
    expect(wide.lights.length).toBeLessThanOrEqual(75);
    expect(compact.lights.length).toBeGreaterThanOrEqual(18);
    expect(compact.lights.length).toBeLessThan(wide.lights.length);
    for (const light of wide.lights) {
      expect(light.x).toBeGreaterThan(FINALE_TREE.centerX - FINALE_TREE.halfWidth);
      expect(light.x).toBeLessThan(FINALE_TREE.centerX + FINALE_TREE.halfWidth);
      expect(light.y).toBeGreaterThan(FINALE_TREE.topY);
      expect(light.y).toBeLessThan(FINALE_TREE.bottomY);
      expect(light.size).toBeGreaterThanOrEqual(2.3);
      expect(light.size).toBeLessThanOrEqual(4.05);
    }
  });
});
