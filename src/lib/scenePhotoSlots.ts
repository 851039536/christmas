import type { SceneId } from '../types';
import type { ScenePhotoSlot, SceneShape } from './sceneSpec';

/**
 * 冬季主景的照片槽位：坐标与各模板已有的构图常量对齐（viewBox 0 0 300 470，未镜像）。
 * 槽位数量是静态的，故事的照片分配直接读这里的长度；模板 builder 负责补上每日变化的回落图元。
 */
export type WinterPhotoSceneId = Extract<SceneId, `winter-${string}`>;
export type PhotoSlotAnchor = Omit<ScenePhotoSlot, 'fallback'>;

function ring(r: number): SceneShape[] {
  return [{ tag: 'circle', cx: 0, cy: 0, r, className: 'photo-ring' }];
}

/** 树上挂饰：顶部有挂绳与金色挂帽 */
function treeFrame(r: number): SceneShape[] {
  return [
    { tag: 'line', x1: 0, y1: -r, x2: 0, y2: -r - 7, className: 'photo-wire' },
    { tag: 'circle', cx: 0, cy: 0, r, className: 'photo-ring' },
    { tag: 'path', d: `M-3.4 ${-r - 3.4}H3.4V${-r + 1}H-3.4Z`, className: 'photo-cap' }
  ];
}

/** 礼盒照片上的蝴蝶结 */
function bow(top: number, width: number): SceneShape[] {
  const k = width * 0.16;
  return [
    {
      tag: 'path',
      d: `M0 ${top}C${(-k).toFixed(1)} ${top - 8} ${(-k * 2.2).toFixed(1)} ${top - 2} ${(-k * 0.5).toFixed(1)} ${top + 1}`,
      className: 'gold'
    },
    {
      tag: 'path',
      d: `M0 ${top}C${k.toFixed(1)} ${top - 8} ${(k * 2.2).toFixed(1)} ${top - 2} ${(k * 0.5).toFixed(1)} ${top + 1}`,
      className: 'gold'
    }
  ];
}

export const WINTER_PHOTO_SLOTS: Record<WinterPhotoSceneId, readonly PhotoSlotAnchor[]> = {
  'winter-tree': [
    {
      cx: 119,
      cy: 180,
      width: 52,
      height: 52,
      shape: 'circle',
      at: 3.3,
      sway: 'bell',
      frame: treeFrame(26)
    },
    {
      cx: 181,
      cy: 180,
      width: 52,
      height: 52,
      shape: 'circle',
      at: 3.42,
      sway: 'bell',
      frame: treeFrame(26)
    },
    {
      cx: 150,
      cy: 248,
      width: 52,
      height: 52,
      shape: 'circle',
      at: 3.54,
      sway: 'bell',
      frame: treeFrame(26)
    }
  ],
  'winter-snowman': [
    {
      cx: 150,
      cy: 322,
      width: 56,
      height: 56,
      shape: 'circle',
      at: 3.22,
      frame: ring(28)
    }
  ],
  'winter-cottage': [
    {
      cx: 111,
      cy: 357,
      width: 34,
      height: 34,
      shape: 'rounded',
      at: 3.05,
      frame: [{ tag: 'rect', x: -15.5, y: -15.5, width: 31, height: 31, rx: 2.5, className: 'photo-ring' }]
    },
    {
      cx: 189,
      cy: 357,
      width: 34,
      height: 34,
      shape: 'rounded',
      at: 3.16,
      frame: [{ tag: 'rect', x: -15.5, y: -15.5, width: 31, height: 31, rx: 2.5, className: 'photo-ring' }]
    },
    {
      cx: 150,
      cy: 286,
      width: 42,
      height: 42,
      shape: 'circle',
      at: 3.3,
      frame: ring(20.5)
    }
  ],
  'winter-wreath': [
    {
      cx: 150,
      cy: 258,
      width: 100,
      height: 100,
      shape: 'circle',
      at: 3.02,
      frame: ring(49.5)
    }
  ],
  'winter-sleigh': [
    {
      cx: 133,
      cy: 323,
      width: 42,
      height: 42,
      shape: 'rounded',
      at: 3.2,
      sway: 'float',
      frame: [
        { tag: 'rect', x: -20, y: -20, width: 40, height: 40, rx: 5, className: 'photo-ring' },
        ...bow(-20, 42)
      ]
    },
    {
      cx: 174,
      cy: 330,
      width: 36,
      height: 28,
      shape: 'rounded',
      at: 3.34,
      sway: 'float',
      frame: [
        { tag: 'rect', x: -17, y: -13, width: 34, height: 26, rx: 4, className: 'photo-ring' },
        ...bow(-13, 36)
      ]
    }
  ],
  'winter-lantern': [
    {
      cx: 150,
      cy: 293,
      width: 38,
      height: 98,
      shape: 'rounded',
      at: 3.05,
      frame: [{ tag: 'rect', x: -17.5, y: -47, width: 35, height: 94, rx: 3, className: 'photo-ring' }]
    }
  ],
  'winter-hearth': [
    {
      cx: 150,
      cy: 230,
      width: 52,
      height: 64,
      shape: 'oval',
      at: 3.06,
      frame: [
        { tag: 'ellipse', cx: 0, cy: 0, rx: 24.5, ry: 30.5, className: 'photo-ring' },
        { tag: 'line', x1: 0, y1: -39, x2: 0, y2: -33, className: 'photo-wire' }
      ]
    },
    {
      cx: 106,
      cy: 275,
      width: 28,
      height: 36,
      shape: 'arch',
      at: 3.18,
      frame: [
        { tag: 'path', d: 'M-16 18V-3Q-16 -20 0 -20Q16 -20 16 -3V18Z', className: 'photo-ring' },
        { tag: 'line', x1: -11, y1: 19, x2: 11, y2: 19, className: 'photo-wire' }
      ]
    },
    {
      cx: 194,
      cy: 275,
      width: 28,
      height: 36,
      shape: 'arch',
      at: 3.3,
      frame: [
        { tag: 'path', d: 'M-16 18V-3Q-16 -20 0 -20Q16 -20 16 -3V18Z', className: 'photo-ring' },
        { tag: 'line', x1: -11, y1: 19, x2: 11, y2: 19, className: 'photo-wire' }
      ]
    }
  ],
  'winter-village': [
    {
      cx: 62,
      cy: 380,
      width: 36,
      height: 36,
      shape: 'rounded',
      at: 3.05,
      frame: [
        { tag: 'rect', x: -16.5, y: -16.5, width: 33, height: 33, rx: 3, className: 'photo-ring' },
        { tag: 'line', x1: 0, y1: -16.5, x2: 0, y2: 16.5, className: 'photo-wire' },
        { tag: 'line', x1: -16.5, y1: 0, x2: 16.5, y2: 0, className: 'photo-wire' }
      ]
    },
    {
      cx: 150,
      cy: 352,
      width: 38,
      height: 38,
      shape: 'circle',
      at: 3.18,
      frame: ring(18.5)
    },
    {
      cx: 222,
      cy: 372,
      width: 32,
      height: 36,
      shape: 'rounded',
      at: 3.3,
      frame: [
        { tag: 'rect', x: -14.5, y: -16.5, width: 29, height: 33, rx: 3, className: 'photo-ring' },
        { tag: 'line', x1: 0, y1: -16.5, x2: 0, y2: 16.5, className: 'photo-wire' },
        { tag: 'line', x1: -14.5, y1: -2, x2: 14.5, y2: -2, className: 'photo-wire' }
      ]
    }
  ]
};

/** 某个冬季模板的照片槽位数；非冬季模板为 0 */
export function winterPhotoSlotCount(sceneId: SceneId): number {
  return sceneId in WINTER_PHOTO_SLOTS ? WINTER_PHOTO_SLOTS[sceneId as WinterPhotoSceneId].length : 0;
}
