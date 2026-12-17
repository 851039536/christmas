import type { Season } from '../types';
import { hashSeed, mulberry32 } from './random';
import {
  flowerPath,
  leafPath,
  snowflakePath,
  sparklePath,
  starPath
} from './sceneKit';

/**
 * 春秋单页宽屏（≥1024px）两翼的季节线稿装饰。
 * 只输出数据与路径：位置、大小、旋转、色调由日期种子决定，同日稳定、隔日微变。
 */

export type WingSide = 'left' | 'right';
export type WingTone = 'gold' | 'pine';
export type WingMotifKind = 'blossom' | 'leaf' | 'snow' | 'spark' | 'star';
/** 持续动效：摆动 / 漂浮 / 闪烁 / 横向漂移 */
export type WingMotion = 'sway' | 'float' | 'twinkle' | 'drift';

export interface WingMotif {
  side: WingSide;
  kind: WingMotifKind;
  /** 侧栏 SVG 坐标（viewBox 见 WING_VIEW） */
  x: number;
  y: number;
  size: number;
  rotate: number;
  tone: WingTone;
  opacity: number;
  /** 由种子决定的内层动效与错峰延迟（秒，负值表示从周期中段开始） */
  motion: WingMotion;
  delay: number;
}

/** 每条侧栏的局部坐标系，宽高比约 1:2.9，贴合桌面端两侧的竖向留白 */
export const WING_VIEW = { width: 160, height: 460 } as const;

const SALT = 0x3c6ef372;
const SIDE_STEP = 977;

/** 每季八个装饰位，沿侧栏自上而下错落排布 */
const KINDS: Record<Season, readonly WingMotifKind[]> = {
  spring: ['blossom', 'leaf', 'blossom', 'spark', 'leaf', 'spark', 'blossom', 'leaf'],
  summer: ['spark', 'leaf', 'spark', 'star', 'spark', 'leaf', 'spark', 'leaf'],
  autumn: ['leaf', 'spark', 'leaf', 'star', 'leaf', 'spark', 'leaf', 'spark'],
  winter: ['snow', 'spark', 'snow', 'star', 'snow', 'spark', 'snow', 'star']
};

const X_BASE = [44, 102, 48, 108, 52, 100, 60, 96] as const;
const Y_BASE = [58, 102, 150, 200, 250, 300, 350, 404] as const;

const SIZE_BY_KIND: Record<WingMotifKind, readonly [number, number]> = {
  blossom: [20, 27],
  leaf: [18, 26],
  snow: [16, 22],
  spark: [10, 15],
  star: [9, 14]
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));
const round1 = (value: number): number => Math.round(value * 10) / 10;
const round2 = (value: number): number => Math.round(value * 100) / 100;

/** 单个装饰的 SVG 路径（原点在锚点处，向上生长） */
export function wingMotifPath(kind: WingMotifKind, size: number): string {
  switch (kind) {
    case 'blossom':
      return flowerPath(size * 0.5);
    case 'leaf':
      return leafPath(size * 2.2, size * 0.62);
    case 'snow':
      return snowflakePath(0, 0, size * 0.55);
    case 'spark':
      return sparklePath(0, 0, size * 0.55);
    case 'star':
      return starPath(0, 0, size * 0.62, size * 0.26, 5);
  }
}

export function buildWingMotifs(season: Season, seed: number): WingMotif[] {
  const kinds = KINDS[season];
  const motifs: WingMotif[] = [];
  const sides: readonly WingSide[] = ['left', 'right'];

  sides.forEach((side, sideIndex) => {
    const rng = mulberry32(hashSeed(seed ^ SALT) + sideIndex * SIDE_STEP);
    kinds.forEach((kind, index) => {
      const [minSize, maxSize] = SIZE_BY_KIND[kind];
      const size = minSize + rng() * (maxSize - minSize);
      const x = clamp(
        X_BASE[index] + (rng() - 0.5) * 26 + sideIndex * 6,
        16,
        WING_VIEW.width - 16
      );
      const y = clamp(Y_BASE[index] + (rng() - 0.5) * 16, 28, WING_VIEW.height - 28);
      const rotate = kind === 'leaf' ? -55 + rng() * 110 : (rng() - 0.5) * 50;
      const tone: WingTone = rng() < 0.55 ? 'gold' : 'pine';
      const opacity = 0.36 + rng() * 0.32;
      let motion: WingMotion;
      if (kind === 'spark' || kind === 'star') {
        motion = 'twinkle';
      } else if (kind === 'leaf') {
        motion = rng() < 0.55 ? 'sway' : 'drift';
      } else if (kind === 'blossom') {
        motion = rng() < 0.5 ? 'sway' : 'float';
      } else {
        motion = rng() < 0.55 ? 'float' : 'drift';
      }
      const delay = -round2(rng() * 7.5);

      motifs.push({
        side,
        kind,
        x: round1(x),
        y: round1(y),
        size: round1(size),
        rotate: round1(rotate),
        tone,
        opacity: round2(opacity),
        motion,
        delay
      });
    });
  });

  return motifs;
}
