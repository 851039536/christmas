import { describe, expect, it } from 'vitest';
import { layoutPhotos } from '../lib/layout';
import type { LayoutInput } from '../lib/layout';
import { hashSeed, mulberry32 } from '../lib/random';
import type { AnimPreset, FramePlacement, LayoutVariant, SceneBox } from '../types';

const ANIM: AnimPreset = {
  titleStep: 0.03,
  enter: 'left',
  stagger: 0.16,
  floatDur: 9,
  floatAmp: 4,
  tilt: 4,
  drawOrder: 'forward'
};

interface Screen {
  W: number;
  H: number;
  headBottom: number;
  footTop: number;
  box: SceneBox;
}

const DESKTOP: Screen = {
  W: 1440,
  H: 900,
  headBottom: 128,
  footTop: 770,
  box: { left: 540, top: 180, right: 900, bottom: 720 }
};

const MOBILE: Screen = {
  W: 390,
  H: 844,
  headBottom: 118,
  footTop: 770,
  box: { left: 85, top: 250, right: 305, bottom: 595 }
};

const WIDE_SCREENS: Screen[] = [
  {
    W: 1024,
    H: 768,
    headBottom: 132,
    footTop: 660,
    box: { left: 352, top: 150, right: 672, bottom: 518 }
  },
  {
    W: 1280,
    H: 720,
    headBottom: 140,
    footTop: 610,
    box: { left: 484, top: 160, right: 796, bottom: 491 }
  },
  {
    W: 1440,
    H: 900,
    headBottom: 150,
    footTop: 760,
    box: { left: 490, top: 170, right: 950, bottom: 630 }
  },
  {
    W: 1920,
    H: 1080,
    headBottom: 170,
    footTop: 920,
    box: { left: 720, top: 190, right: 1200, bottom: 760 }
  }
];

function make(
  count: number,
  variant: LayoutVariant,
  screen: Screen = DESKTOP,
  seed = 42
): LayoutInput {
  return { count, variant, ...screen, anim: ANIM, rng: mulberry32(seed) };
}

function overlaps(a: FramePlacement, b: FramePlacement): boolean {
  return !(
    a.x + a.size <= b.x ||
    a.x >= b.x + b.size ||
    a.y + a.size <= b.y ||
    a.y >= b.y + b.size
  );
}

function hitsScene(p: FramePlacement, box: SceneBox): boolean {
  return p.x + p.size > box.left && p.x < box.right && p.y + p.size > box.top && p.y < box.bottom;
}

const CASES: ReadonlyArray<readonly [number, LayoutVariant]> = [
  [1, 'hero-left'],
  [1, 'hero-right'],
  [1, 'scatter'],
  [2, 'duo-split'],
  [2, 'duo-stack'],
  [2, 'scatter'],
  [3, 'triptych-arc'],
  [3, 'filmstrip'],
  [3, 'scatter']
];

describe('layoutPhotos', () => {
  it('返回与张数一致的照片位置', () => {
    CASES.forEach(([count, variant]) => {
      expect(layoutPhotos(make(count, variant))).toHaveLength(count);
    });
  });

  it('所有位置落在视口与页眉页脚之间', () => {
    CASES.forEach(([count, variant]) => {
      layoutPhotos(make(count, variant)).forEach((p) => {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeGreaterThanOrEqual(DESKTOP.headBottom);
        expect(p.x + p.size).toBeLessThanOrEqual(DESKTOP.W);
        expect(p.y + p.size).toBeLessThanOrEqual(DESKTOP.footTop);
      });
    });
  });

  it('照片之间不重叠', () => {
    CASES.forEach(([count, variant]) => {
      const list = layoutPhotos(make(count, variant));
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          expect(overlaps(list[i], list[j])).toBe(false);
        }
      }
    });
  });

  it('照片绕开主景包围盒', () => {
    CASES.forEach(([count, variant]) => {
      layoutPhotos(make(count, variant)).forEach((p) => {
        expect(hitsScene(p, DESKTOP.box)).toBe(false);
      });
    });
  });

  it('移动端同样不越界、不重叠、不压主景', () => {
    CASES.forEach(([count, variant]) => {
      const list = layoutPhotos(make(count, variant, MOBILE));
      list.forEach((p) => {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeGreaterThanOrEqual(MOBILE.headBottom);
        expect(p.x + p.size).toBeLessThanOrEqual(MOBILE.W);
        expect(p.y + p.size).toBeLessThanOrEqual(MOBILE.footTop);
        expect(hitsScene(p, MOBILE.box)).toBe(false);
      });
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          expect(overlaps(list[i], list[j])).toBe(false);
        }
      }
    });
  });

  it('宽屏放大后仍不越界、不重叠、不压主景', () => {
    WIDE_SCREENS.forEach((screen) => {
      CASES.forEach(([count, variant]) => {
        const list = layoutPhotos({ ...make(count, variant, screen), wide: true });
        expect(list).toHaveLength(count);
        list.forEach((p) => {
          expect(p.x, `${screen.W}-${count}-${variant}`).toBeGreaterThanOrEqual(0);
          expect(p.y, `${screen.W}-${count}-${variant}`).toBeGreaterThanOrEqual(screen.headBottom);
          expect(p.x + p.size, `${screen.W}-${count}-${variant}`).toBeLessThanOrEqual(screen.W);
          expect(p.y + p.size, `${screen.W}-${count}-${variant}`).toBeLessThanOrEqual(screen.footTop);
          expect(hitsScene(p, screen.box), `${screen.W}-${count}-${variant}`).toBe(false);
        });
        for (let i = 0; i < list.length; i++) {
          for (let j = i + 1; j < list.length; j++) {
            expect(overlaps(list[i], list[j]), `${screen.W}-${count}-${variant}`).toBe(false);
          }
        }
      });
    });
  });

  it('宽屏照片比同尺寸的普通照片更大，compact 仍然优先', () => {
    WIDE_SCREENS.forEach((screen) => {
      [1, 2, 3].forEach((count) => {
        const variants: LayoutVariant[] = count === 1 ? ['hero-left'] : count === 2 ? ['duo-split'] : ['triptych-arc'];
        const normal = layoutPhotos(make(count, variants[0], screen))[0];
        const wide = layoutPhotos({ ...make(count, variants[0], screen), wide: true })[0];
        expect(wide.size).toBeGreaterThan(normal.size);
      });
    });
    const compact = layoutPhotos({ ...make(1, 'hero-left', WIDE_SCREENS[2]), wide: true, compact: true })[0];
    expect(compact.size).toBeLessThanOrEqual(100);
  });

  it('同一天同一模板结果稳定', () => {
    expect(layoutPhotos(make(3, 'triptych-arc', DESKTOP, 7))).toEqual(
      layoutPhotos(make(3, 'triptych-arc', DESKTOP, 7))
    );
  });

  it('移动端把照片收在页眉下方，避开底部祝词', () => {
    CASES.forEach(([count, variant]) => {
      const list = layoutPhotos({ ...make(count, variant, MOBILE), preferTop: true, compact: true });
      list.forEach((p) => {
        expect(p.y).toBeGreaterThanOrEqual(MOBILE.headBottom);
        expect(p.y + p.size, `${count}-${variant}`).toBeLessThanOrEqual(MOBILE.box.top);
        expect(hitsScene(p, MOBILE.box)).toBe(false);
      });
    });
  });

  it('张数为 0 时返回空数组', () => {
    expect(layoutPhotos(make(0, 'scatter'))).toEqual([]);
  });
});

const SHAPES = ['circle', 'rounded', 'polaroid', 'arch', 'oval', 'stamp', 'film'];
const FINISHES = ['plain', 'gilt', 'double', 'dashed'];
const TAPES = ['none', 'top', 'corner'];
const FILTERS = ['none', 'warm', 'cool', 'mono', 'fade'];
const REVEALS = ['drift', 'zoom', 'spin', 'flip', 'drop'];
const CAPTIONS = ['index', 'none', 'wide'];
const SHADOWS = ['soft', 'lift', 'deep'];
const SEEDS = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89];

describe('相框风格组合', () => {
  it('每张照片的风格字段都在枚举内', () => {
    SEEDS.forEach((seed) => {
      layoutPhotos(make(3, 'scatter', DESKTOP, seed)).forEach((p) => {
        expect(SHAPES).toContain(p.shape);
        expect(FINISHES).toContain(p.finish);
        expect(TAPES).toContain(p.tape);
        expect(FILTERS).toContain(p.filter);
        expect(REVEALS).toContain(p.reveal);
        expect(CAPTIONS).toContain(p.caption);
        expect(SHADOWS).toContain(p.shadow);
      });
    });
  });

  it('换种子会换出不同的形状与入场方式', () => {
    const shapes = new Set<string>();
    const reveals = new Set<string>();
    SEEDS.forEach((seed) => {
      layoutPhotos(make(3, 'scatter', DESKTOP, seed)).forEach((p) => {
        shapes.add(p.shape);
        reveals.add(p.reveal);
      });
    });
    expect(shapes.size).toBeGreaterThanOrEqual(4);
    expect(reveals.size).toBeGreaterThanOrEqual(3);
  });

  it('胶片框不贴胶带，且只用素描边', () => {
    SEEDS.forEach((seed) => {
      layoutPhotos(make(3, 'filmstrip', DESKTOP, seed))
        .filter((p) => p.shape === 'film')
        .forEach((p) => {
          expect(p.tape).toBe('none');
          expect(p.finish).toBe('plain');
        });
    });
  });

  it('只有位移入场带方向向量', () => {
    SEEDS.forEach((seed) => {
      layoutPhotos(make(3, 'scatter', DESKTOP, seed)).forEach((p) => {
        if (p.reveal !== 'drift') {
          expect(p.fx).toBe(0);
          expect(p.fy).toBe(0);
        }
      });
    });
  });

  it('同一天照片各自的风格不必相同', () => {
    const list = layoutPhotos(make(3, 'scatter', DESKTOP, 2026));
    const shapes = new Set(list.map((p) => p.shape));
    expect(shapes.size).toBeGreaterThan(1);
  });
});

describe('布局边界', () => {
  const NARROW: Screen = {
    W: 300,
    H: 520,
    headBottom: 110,
    footTop: 500,
    box: { left: 40, top: 130, right: 260, bottom: 470 }
  };

  it('极窄视口仍能把照片放进视口（走 findLoose 兜底）', () => {
    const list = layoutPhotos({ ...make(3, 'scatter', NARROW), compact: true });
    expect(list).toHaveLength(3);
    list.forEach((p) => {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x + p.size).toBeLessThanOrEqual(NARROW.W);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y + p.size).toBeLessThanOrEqual(NARROW.H);
    });
  });

  it('hero-right 右侧没空间时回落到左侧', () => {
    const flush: Screen = {
      ...DESKTOP,
      box: { left: 1000, top: 180, right: 1440, bottom: 720 }
    };
    const [only] = layoutPhotos(make(1, 'hero-right', flush));
    expect(only.x + only.size).toBeLessThanOrEqual(flush.box.left);
  });

  it('compact 会缩小照片', () => {
    const normal = layoutPhotos(make(1, 'hero-left', MOBILE))[0];
    const compact = layoutPhotos({ ...make(1, 'hero-left', MOBILE), compact: true })[0];
    expect(compact.size).toBeLessThan(normal.size);
  });
});

describe('风格随机流', () => {
  it('风格只由 styleRng 决定，与位置搜索消耗的 rng 无关', () => {
    const styleA = () => mulberry32(hashSeed(2026 + 337));
    const a = layoutPhotos({ ...make(3, 'scatter', DESKTOP, 2026), styleRng: styleA() });
    // 换一条位置流（落点搜索次数不同），风格流保持一致
    const b = layoutPhotos({ ...make(3, 'scatter', DESKTOP, 99), styleRng: styleA() });
    expect(b.map((p) => [p.shape, p.finish, p.tape, p.reveal])).toEqual(
      a.map((p) => [p.shape, p.finish, p.tape, p.reveal])
    );
  });

  it('不给 styleRng 时退回 rng，结果仍然可复现', () => {
    expect(layoutPhotos(make(2, 'duo-split', DESKTOP, 8))).toEqual(
      layoutPhotos(make(2, 'duo-split', DESKTOP, 8))
    );
  });
});
