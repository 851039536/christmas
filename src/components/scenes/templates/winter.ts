import { WINTER_PHOTO_SLOTS } from '../../../lib/scenePhotoSlots';
import type { PhotoSlotAnchor, WinterPhotoSceneId } from '../../../lib/scenePhotoSlots';
import type { SceneBuilder, SceneDecor, ScenePhotoSlot, SceneShape, SceneSpec } from '../../../lib/sceneSpec';
import {
  chance,
  circlePath,
  grassTuft,
  range,
  snowflakePath,
  sparklePath,
  starPath
} from '../../../lib/sceneKit';
import { int, pick, sample } from '../../../lib/random';

const GROUND = 428;

/** 把静态槽位表转成场景槽位：每日变化的回落图元由各模板自己补上 */
function withFallbacks(
  id: WinterPhotoSceneId,
  fallbackOf: (anchor: PhotoSlotAnchor, index: number) => SceneShape[]
): ScenePhotoSlot[] {
  return WINTER_PHOTO_SLOTS[id].map((anchor, index) => ({
    ...anchor,
    fallback: fallbackOf(anchor, index)
  }));
}

function snowDots(rng: () => number, count: number, at = 3.6): SceneDecor[] {
  return sample(
    rng,
    [
      [42, 70],
      [72, 132],
      [232, 96],
      [258, 164],
      [58, 208],
      [244, 236],
      [34, 296],
      [266, 310],
      [84, 58],
      [212, 44]
    ] as const,
    count
  ).map(([x, y], index) => ({
    at: at + index * 0.12,
    mode: 'pop' as const,
    sway: 'twinkle' as const,
    transform: `translate(${x} ${y})`,
    shapes: [{ tag: 'path' as const, d: snowflakePath(0, 0, range(rng, 4.5, 7)), className: 'gold' }]
  }));
}

function snowMounds(flipSide: boolean): string[] {
  const left = 'M14 428Q36 416 62 424Q74 426 84 428';
  const right = 'M216 428Q234 420 252 424Q270 426 286 428';
  return flipSide ? [right, left] : [left, right];
}

/* ---------------------------------------------------------- 圣诞树 */

const TREE_OUTLINE =
  'M150 24Q140.5 81 116 116Q105.9 166.8 80 198Q70.5 248.8 46 280Q37.6 330.8 16 362L284 362Q262.4 330.8 254 280Q229.5 248.8 220 198Q194.1 166.8 184 116Q159.5 81 150 24Z';

const TREE_ORNAMENT_SLOTS: ReadonlyArray<readonly [number, number, number]> = [
  [149.6, 76.5, 2.2],
  [133, 130.2, 3],
  [150.7, 130.2, 2.3],
  [168.7, 130.2, 3],
  [115, 215.1, 2.3],
  [151.4, 215.1, 3],
  [188.5, 215.1, 2.3],
  [98, 300, 3],
  [152.1, 300, 2.3],
  [207.2, 300, 3],
  [61.6, 341, 2.3],
  [238.4, 341, 3]
];

const TREE_LINES: ReadonlyArray<{ d: string; dur: number }> = [
  { d: TREE_OUTLINE, dur: 1.7 },
  { d: 'M139.5 71Q150 74.5 160.5 71', dur: 0.7 },
  { d: 'M116 116Q150 130 184 116', dur: 0.8 },
  { d: 'M80 198Q150 216 220 198', dur: 0.9 },
  { d: 'M46 280Q150 302 254 280', dur: 1 },
  { d: 'M146 362V424M154 362V424', dur: 0.5 }
];

function gift(
  x: number,
  y: number,
  w: number,
  h: number,
  at: number,
  withBow: boolean
): SceneDecor {
  const midX = x + w / 2;
  const midY = y + h * 0.42;
  const shapes: SceneDecor['shapes'] = [
    { tag: 'path', d: `M${x} ${y}H${x + w}V${y + h}H${x}Z`, className: 'paper-fill' },
    { tag: 'path', d: `M${midX} ${y}V${y + h}`, className: 'gold' },
    { tag: 'path', d: `M${x} ${midY}H${x + w}`, className: 'gold' }
  ];
  if (withBow) {
    shapes.push(
      { tag: 'path', d: `M${midX} ${y}C${midX - 9} ${y - 11} ${midX - 18} ${y - 4} ${midX - 4} ${y + 1}` },
      { tag: 'path', d: `M${midX} ${y}C${midX + 9} ${y - 11} ${midX + 18} ${y - 4} ${midX + 4} ${y + 1}` }
    );
  }
  return { at, mode: 'pop', sway: 'float', transform: `translate(0 0)`, shapes };
}

/** 礼盒的局部坐标画法（以礼盒中心为原点），用于雪橇照片槽位的回落图元 */
function giftLocal(w: number, h: number, withBow: boolean): SceneShape[] {
  const midY = -h / 2 + h * 0.42;
  const shapes: SceneShape[] = [
    { tag: 'path', d: `M${-w / 2} ${-h / 2}H${w / 2}V${h / 2}H${-w / 2}Z`, className: 'paper-fill' },
    { tag: 'path', d: `M0 ${-h / 2}V${h / 2}`, className: 'gold' },
    { tag: 'path', d: `M${-w / 2} ${midY.toFixed(2)}H${w / 2}`, className: 'gold' }
  ];
  if (withBow) {
    shapes.push(
      { tag: 'path', d: `M0 ${-h / 2}C-7 ${-h / 2 - 9} -14 ${-h / 2 - 3} -3 ${-h / 2 + 1}` },
      { tag: 'path', d: `M0 ${-h / 2}C7 ${-h / 2 - 9} 14 ${-h / 2 - 3} 3 ${-h / 2 + 1}` }
    );
  }
  return shapes;
}

export const winterTree: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const ornamentCount = int(rng, 8, 12);
  const ornaments = sample(rng, TREE_ORNAMENT_SLOTS, ornamentCount).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const giftCount = int(rng, 2, 3);

  const decor: SceneDecor[] = [
    ...ornaments.map(([cx, cy, r], index) => ({
      at: 3.15 + index * 0.07,
      mode: 'pop' as const,
      sway: 'twinkle' as const,
      shapes: [{ tag: 'circle' as const, cx, cy, r, className: 'gold' }]
    })),
    {
      at: 3.38,
      mode: 'pop',
      sway: 'bell',
      transform: 'translate(118 0)',
      shapes: [
        { tag: 'path', d: 'M0 288V294' },
        { tag: 'path', d: 'M-9 310C-9 298 -5 294 0 294C5 294 9 298 9 310Z', className: 'paper-fill' },
        { tag: 'path', d: 'M-11 310H11' },
        { tag: 'circle', cx: 0, cy: 313, r: 2.2, className: 'gold' }
      ]
    },
    {
      at: 3.6,
      mode: 'pop',
      sway: 'bell',
      transform: 'translate(186 0)',
      shapes: [
        { tag: 'path', d: 'M0 286V292' },
        { tag: 'path', d: 'M-9 308C-9 296 -5 292 0 292C5 292 9 296 9 308Z', className: 'paper-fill' },
        { tag: 'path', d: 'M-11 308H11' },
        { tag: 'circle', cx: 0, cy: 311, r: 2.2, className: 'gold' }
      ]
    }
  ];

  const gifts: Array<[number, number, number, number, boolean]> = [
    [58, 386, 62, 42, true],
    [174, 396, 56, 32, true],
    [131, 402, 38, 26, false]
  ];
  for (let i = 0; i < giftCount; i++) {
    const [x, y, w, h, bow] = gifts[i];
    decor.push(gift(x, y, w, h, 3.78 + i * 0.16, bow));
  }

  decor.push({
    at: 3.12,
    mode: 'pop',
    sway: 'twinkle',
    className: 'star',
    transform: 'translate(150 0)',
    shapes: [{ tag: 'path', d: starPath(0, 16, 15, 6) }]
  });

  decor.push(...snowDots(rng, int(rng, 3, 5), 3.7));

  const spec: SceneSpec = {
    label: '装饰着彩球与礼物的圣诞树',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 88, ry: 5 },
    fills: [{ d: TREE_OUTLINE, className: 'scene-fill' }],
    lines: [
      ...TREE_LINES,
      ...snowMounds(flip).map((d) => ({ d, dur: 0.5 }))
    ],
    decor,
    photos: withFallbacks('winter-tree', (anchor) => {
      const radius = Math.min(anchor.width, anchor.height) / 2;
      return [
        { tag: 'circle', cx: 0, cy: 0, r: radius, className: 'gold soft-fill' },
        {
          tag: 'path',
          d: starPath(0, 0, radius * 0.42, radius * 0.17, 5),
          className: 'gold'
        }
      ];
    })
  };
  return spec;
};

/* ---------------------------------------------------------- 雪人 */

export const winterSnowman: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const hatStyle = pick(rng, ['top', 'beanie', 'bucket'] as const);
  const scarfTail = chance(rng, 0.5);
  const snowCount = int(rng, 4, 7);
  const hasBird = chance(rng, 0.65);
  const hasGift = chance(rng, 0.55);
  const bottomY = 370;
  const middleY = 312;
  const headY = 260;
  const hatTilt = range(rng, -5, 5);

  const lines = [
    { d: circlePath(150, bottomY, 54), dur: 1.2 },
    { d: circlePath(150, middleY, 39), dur: 1.0 },
    { d: circlePath(150, headY, 28), dur: 0.9 },
    { d: 'M112 306Q96 294 80 286M80 286Q70 276 64 262M80 286Q72 292 62 294', dur: 0.6 },
    { d: 'M188 306Q204 294 220 288M220 288Q230 278 236 264M220 288Q228 296 240 298', dur: 0.6 },
    { d: 'M124 286Q150 298 176 286', dur: 0.6 },
    { d: scarfTail ? 'M166 290Q174 312 168 334' : 'M134 290Q126 312 132 334', dur: 0.5 },
    { d: 'M130 300Q150 310 170 300', dur: 0.5 },
    ...snowMounds(flip).map((d) => ({ d, dur: 0.45 })),
    { d: grassTuft(66, 16, -2), dur: 0.35 },
    { d: grassTuft(228, 14, 2), dur: 0.35 }
  ];

  if (hatStyle === 'top') {
    lines.push(
      { d: 'M122 238V190H178V238', dur: 0.7 },
      { d: 'M118 238H182', dur: 0.5 },
      { d: 'M122 224H178', dur: 0.4 }
    );
  } else if (hatStyle === 'bucket') {
    lines.push(
      { d: 'M124 238L132 192H168L176 238', dur: 0.7 },
      { d: 'M128 220H172', dur: 0.4 }
    );
  } else {
    lines.push(
      { d: 'M124 236Q150 200 176 236', dur: 0.7 },
      { d: 'M124 236Q150 246 176 236', dur: 0.45 },
      { d: 'M138 220Q150 212 162 220', dur: 0.35 }
    );
  }

  const decor: SceneDecor[] = [
    {
      at: 3.0,
      mode: 'pop',
      className: 'face',
      shapes: [
        { tag: 'circle', cx: 139, cy: 253, r: 2.4, className: 'ink-dot' },
        { tag: 'circle', cx: 161, cy: 253, r: 2.4, className: 'ink-dot' },
        { tag: 'path', d: 'M134 271Q150 279 166 271', className: 'gold' }
      ]
    },
    {
      at: 3.1,
      mode: 'pop',
      shapes: [{ tag: 'path', d: 'M150 258L170 264L150 267Z', className: 'gold soft-fill' }]
    }
  ];

  if (hatStyle === 'beanie') {
    decor.push({
      at: 3.05,
      mode: 'pop',
      sway: 'twinkle',
      transform: `rotate(${hatTilt} 150 222)`,
      shapes: [{ tag: 'circle', cx: 150, cy: 213, r: 5.5, className: 'gold soft-fill' }]
    });
  } else {
    decor.push({
      at: 3.05,
      mode: 'pop',
      sway: 'twinkle',
      transform: `rotate(${hatTilt} 150 214)`,
      shapes: [{ tag: 'path', d: starPath(150, 216, 6, 2.4, 5), className: 'gold' }]
    });
  }

  if (scarfTail) {
    decor.push({
      at: 3.3,
      mode: 'pop',
      shapes: [
        { tag: 'path', d: 'M168 332V344M164 332V342M172 332V342', className: 'gold' }
      ]
    });
  }

  if (hasBird) {
    decor.push({
      at: 3.55,
      mode: 'pop',
      sway: 'twinkle',
      transform: 'translate(218 280)',
      shapes: [
        { tag: 'path', d: 'M0 0Q6 -8 12 -2Q18 -8 24 0', className: 'gold' },
        { tag: 'circle', cx: 4, cy: -2, r: 1.4, className: 'ink-dot' }
      ]
    });
  }

  if (hasGift) {
    decor.push({
      at: 3.7,
      mode: 'pop',
      shapes: [
        { tag: 'path', d: 'M200 396H240V424H200Z', className: 'paper-fill' },
        { tag: 'path', d: 'M220 396V424M200 408H240', className: 'gold' }
      ]
    });
  }

  decor.push(...snowDots(rng, snowCount, 3.5));

  return {
    label: '围着围巾、戴着帽子的雪人',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 72, ry: 5 },
    lines,
    decor,
    photos: withFallbacks('winter-snowman', () => [
      { tag: 'circle', cx: 0, cy: -18, r: 2.6, className: 'gold' },
      { tag: 'circle', cx: 0, cy: 8, r: 2.6, className: 'gold' },
      { tag: 'circle', cx: 0, cy: 34, r: 2.6, className: 'gold' }
    ])
  };
};

/* ---------------------------------------------------------- 雪中小屋 */

export const winterCottage: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const smokeCount = int(rng, 2, 4);
  const windowLit = chance(rng, 0.7);
  const hasWreath = chance(rng, 0.7);
  const snowCount = int(rng, 3, 6);
  const treeHeight = range(rng, 58, 78);

  const lines = [
    { d: 'M86 424V310H214V424', dur: 1.2 },
    { d: 'M62 320L150 244L238 320', dur: 1.1 },
    { d: 'M74 312Q104 292 150 252Q196 292 226 312', dur: 0.9 },
    { d: 'M184 276V238H202V288', dur: 0.6 },
    { d: 'M180 238H206', dur: 0.4 },
    { d: 'M136 424V366Q136 350 150 350Q164 350 164 366V424', dur: 0.8 },
    { d: 'M94 340H128V374H94Z', dur: 0.6 },
    { d: 'M111 340V374M94 357H128', dur: 0.4 },
    { d: 'M172 340H206V374H172Z', dur: 0.6 },
    { d: 'M189 340V374M172 357H206', dur: 0.4 },
    { d: circlePath(150, 286, 21), dur: 0.5 },
    { d: 'M150 265V307', dur: 0.4 },
    { d: 'M129 286H171', dur: 0.4 },
    { d: 'M142 424H158', dur: 0.3 },
    { d: `M44 ${GROUND - treeHeight}L28 ${GROUND}L60 ${GROUND}Z`, dur: 0.8 },
    { d: `M46 ${GROUND - treeHeight + 20}L34 ${GROUND - 12}L58 ${GROUND - 12}`, dur: 0.6 },
    { d: `M40 ${GROUND - treeHeight + 38}L32 ${GROUND - 28}L54 ${GROUND - 28}`, dur: 0.5 },
    ...snowMounds(flip).map((d) => ({ d, dur: 0.45 }))
  ];

  const decor: SceneDecor[] = [
    {
      at: 3.45,
      mode: 'pop',
      shapes: [
        { tag: 'circle', cx: 150, cy: 350, r: 7, className: 'gold' }
      ]
    }
  ];

  if (hasWreath) {
    decor.push({
      at: 3.5,
      mode: 'pop',
      sway: 'twinkle',
      transform: 'translate(150 372)',
      shapes: [
        { tag: 'circle', cx: 0, cy: 0, r: 8, className: 'gold' },
        { tag: 'circle', cx: 0, cy: 0, r: 3.5 },
        { tag: 'path', d: 'M0 8V16M-4 8L-7 14M4 8L7 14', className: 'gold' }
      ]
    });
  }

  for (let i = 0; i < smokeCount; i++) {
    const y = 224 - i * 18;
    const x = 193 + (i % 2 === 0 ? -2 : 4);
    decor.push({
      at: 3.5 + i * 0.22,
      mode: 'fade',
      sway: 'cloud',
      transform: `translate(${x} ${y})`,
      shapes: [{ tag: 'path', d: 'M0 0q-10 -10 0 -18q10 -8 0 -16', className: 'smoke' }]
    });
  }

  decor.push(...snowDots(rng, snowCount, 3.6));

  return {
    label: '落雪的松树与小木屋',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 110, ry: 5 },
    fills: [
      { d: 'M86 424V310H214V424Z', className: 'scene-fill' },
      { d: 'M62 320L150 244L238 320Z', className: 'canopy-fill' }
    ],
    lines,
    decor,
    photos: withFallbacks('winter-cottage', (anchor) => {
      if (anchor.shape === 'circle') {
        return [
          { tag: 'circle', cx: 0, cy: 0, r: Math.min(anchor.width, anchor.height) / 2 - 1, className: windowLit ? 'photo-glow' : 'soft-fill' }
        ];
      }
      return [{ tag: 'path', d: 'M-16 -16H16V16H-16Z', className: windowLit ? 'photo-glow' : 'soft-fill' }];
    })
  };
};

/* ---------------------------------------------------------- 圣诞花环 */

function wreathLeaves(radius: number, count: number): string {
  const paths: string[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const cx = 150 + Math.cos(angle) * radius;
    const cy = 258 + Math.sin(angle) * radius;
    const tx = Math.cos(angle);
    const ty = Math.sin(angle);
    const nx = -ty;
    const ny = tx;
    const baseX = cx - tx * 9;
    const baseY = cy - ty * 9;
    const tipX = cx + tx * 13;
    const tipY = cy + ty * 13;
    paths.push(
      `M${baseX.toFixed(1)} ${baseY.toFixed(1)}Q${(cx + nx * 8).toFixed(1)} ${(cy + ny * 8).toFixed(
        1
      )} ${tipX.toFixed(1)} ${tipY.toFixed(1)}Q${(cx - nx * 8).toFixed(1)} ${(cy - ny * 8).toFixed(1)} ${baseX.toFixed(1)} ${baseY.toFixed(1)}`
    );
  }
  return paths.join('');
}

export const winterWreath: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const berrySlots = Array.from({ length: 16 }, (_, i) => {
    const angle = (i / 16) * Math.PI * 2 - Math.PI / 2;
    return [150 + Math.cos(angle) * 68, 258 + Math.sin(angle) * 68] as const;
  });
  const berries = sample(rng, berrySlots, int(rng, 6, 9));
  const bowTail = pick(rng, ['long', 'short'] as const);
  const snowCount = int(rng, 3, 6);
  const leafCount = pick(rng, [16, 18, 20] as const);

  const lines = [
    { d: 'M150 46V154', dur: 0.7 },
    { d: circlePath(150, 258, 88), dur: 1.3 },
    { d: circlePath(150, 258, 52), dur: 1.1 },
    { d: wreathLeaves(70, leafCount), dur: 1.5 },
    { d: 'M150 160Q126 142 116 160Q110 178 132 176Q146 172 150 160Z', dur: 0.7 },
    { d: 'M150 160Q174 142 184 160Q190 178 168 176Q154 172 150 160Z', dur: 0.7 },
    { d: 'M150 160Q132 162 120 178', dur: 0.5 },
    { d: 'M150 160Q168 162 180 178', dur: 0.5 },
    { d: circlePath(150, 160, 5), dur: 0.4 },
    ...(bowTail === 'long'
      ? [
          { d: 'M146 170Q134 204 122 228', dur: 0.6 },
          { d: 'M154 170Q166 204 178 228', dur: 0.6 }
        ]
      : [
          { d: 'M146 170Q138 190 132 204', dur: 0.5 },
          { d: 'M154 170Q162 190 168 204', dur: 0.5 }
        ]),
    ...snowMounds(flip).map((d) => ({ d, dur: 0.45 }))
  ];

  const decor: SceneDecor[] = [
    ...berries.map(([cx, cy], index) => ({
      at: 3.15 + index * 0.06,
      mode: 'pop' as const,
      sway: 'twinkle' as const,
      shapes: [{ tag: 'circle' as const, cx, cy, r: range(rng, 3.2, 4.4), className: 'gold' }]
    })),
    ...snowDots(rng, snowCount, 3.5)
  ];

  return {
    label: '挂着蝴蝶结的圣诞花环',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 60, ry: 4 },
    fills: [
      { d: circlePath(150, 258, 88), className: 'scene-fill' },
      { d: circlePath(150, 258, 52), className: 'paper-fill' }
    ],
    lines,
    decor,
    photos: withFallbacks('winter-wreath', () => [
      { tag: 'path', d: starPath(0, 0, 10, 4, 5), className: 'gold' }
    ])
  };
};

/* ---------------------------------------------------------- 雪橇与礼物 */

export const winterSleigh: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const giftCount = int(rng, 3, 4);
  const hasWreath = chance(rng, 0.6);
  const snowCount = int(rng, 3, 6);
  const rope = range(rng, 24, 46);

  const lines = [
    { d: 'M78 402Q94 420 128 420H226Q246 420 246 402Q246 390 234 390', dur: 1.1 },
    { d: 'M108 396V418M190 396V418', dur: 0.5 },
    { d: 'M80 344H214Q232 344 230 362L220 396H96L78 372Q68 356 80 344Z', dur: 1.2 },
    { d: 'M80 344Q62 330 70 312Q78 300 90 312Q96 320 90 330', dur: 0.7 },
    { d: 'M96 372H220', dur: 0.5 },
    { d: `M78 352Q${60 - rope / 2} 356 ${58 - rope} 374`, dur: 0.5 },
    ...snowMounds(flip).map((d) => ({ d, dur: 0.45 })),
    { d: grassTuft(56, 14, -2), dur: 0.35 }
  ];

  const gifts: Array<[number, number, number, number]> = [
    [112, 302, 42, 42],
    [156, 316, 36, 28],
    [86, 314, 28, 30],
    [194, 322, 30, 22]
  ];
  const decor: SceneDecor[] = [];
  // 前两个礼盒是照片槽位，其余礼盒按种子继续画出
  for (let i = 2; i < giftCount; i++) {
    const [x, y, w, h] = gifts[i];
    const midX = x + w / 2;
    decor.push({
      at: 3.2 + i * 0.14,
      mode: 'pop',
      sway: 'float',
      shapes: [
        { tag: 'path', d: `M${x} ${y}H${x + w}V${y + h}H${x}Z`, className: 'paper-fill' },
        { tag: 'path', d: `M${midX} ${y}V${y + h}`, className: 'gold' },
        { tag: 'path', d: `M${x} ${y + h * 0.42}H${x + w}`, className: 'gold' },
        { tag: 'path', d: `M${midX} ${y}C${midX - 7} ${y - 9} ${midX - 14} ${y - 3} ${midX - 3} ${y + 1}` },
        { tag: 'path', d: `M${midX} ${y}C${midX + 7} ${y - 9} ${midX + 14} ${y - 3} ${midX + 3} ${y + 1}` }
      ]
    });
  }
  if (hasWreath) {
    decor.push({
      at: 3.5,
      mode: 'pop',
      sway: 'twinkle',
      transform: 'translate(128 376)',
      shapes: [
        { tag: 'circle', cx: 0, cy: 0, r: 7, className: 'gold' },
        { tag: 'circle', cx: 0, cy: 0, r: 2.8 }
      ]
    });
  }
  decor.push({
    at: 3.7,
    mode: 'pop',
    sway: 'twinkle',
    transform: 'translate(228 334)',
    shapes: [{ tag: 'path', d: starPath(0, 0, 7, 2.8, 5), className: 'gold' }]
  });
  decor.push(...snowDots(rng, snowCount, 3.5));

  return {
    label: '装满礼物的雪橇',
    flip,
    shadow: { cx: 154, cy: GROUND, rx: 96, ry: 5 },
    fills: [
      { d: 'M80 344H214Q232 344 230 362L220 396H96L78 372Q68 356 80 344Z', className: 'scene-fill' }
    ],
    lines,
    decor,
    photos: withFallbacks('winter-sleigh', (anchor) =>
      giftLocal(anchor.width, anchor.height, true)
    )
  };
};

/* ---------------------------------------------------------- 雪夜提灯 */

export const winterLantern: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const handle = pick(rng, ['arc', 'ring'] as const);
  const sparkCount = int(rng, 3, 5);
  const snowCount = int(rng, 3, 6);
  const hasPine = chance(rng, 0.75);
  const flameY = range(rng, 282, 292);

  const lines = [
    ...(handle === 'arc'
      ? [{ d: 'M122 230Q150 158 178 230', dur: 0.8 }]
      : [{ d: circlePath(150, 206, 18), dur: 0.7 }, { d: 'M150 188V172', dur: 0.3 }]),
    { d: 'M150 166V152', dur: 0.3 },
    { d: 'M110 230L150 200L190 230Z', dur: 0.8 },
    { d: 'M120 230H180V356H120Z', dur: 1.0 },
    { d: 'M130 242H170V344H130Z', dur: 0.8 },
    { d: 'M108 356H192L200 374H100Z', dur: 0.7 },
    { d: 'M104 374H196', dur: 0.4 },
    { d: `M150 ${flameY + 14}Q164 ${flameY} 150 ${flameY - 16}Q136 ${flameY} 150 ${flameY + 14}Z`, dur: 0.6 },
    { d: `M150 ${flameY + 14}V${flameY + 22}`, dur: 0.3 },
    ...snowMounds(flip).map((d) => ({ d, dur: 0.45 }))
  ];

  if (hasPine) {
    lines.push(
      { d: 'M96 420Q74 400 58 380M74 402Q64 384 68 364M84 410Q60 412 44 404', dur: 0.7 },
      { d: 'M204 420Q226 400 242 380M226 402Q236 384 232 364M216 410Q240 412 256 404', dur: 0.7 }
    );
  }

  const decor: SceneDecor[] = [
    ...sample(
      rng,
      [
        [110, 236],
        [190, 236],
        [126, 310],
        [174, 310],
        [118, 386],
        [182, 386]
      ] as const,
      sparkCount
    ).map(([x, y], index) => ({
      at: 3.35 + index * 0.1,
      mode: 'pop' as const,
      sway: 'twinkle' as const,
      transform: `translate(${x} ${y})`,
      shapes: [{ tag: 'path' as const, d: sparklePath(0, 0, range(rng, 4, 6)), className: 'gold' }]
    })),
    {
      at: 3.4,
      mode: 'pop',
      shapes: [
        { tag: 'circle', cx: 58, cy: 382, r: 2.6, className: 'gold' },
        { tag: 'circle', cx: 242, cy: 382, r: 2.6, className: 'gold' }
      ]
    },
    ...snowDots(rng, snowCount, 3.5)
  ];

  return {
    label: '雪地里亮着烛火的提灯',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 78, ry: 5 },
    fills: [{ d: 'M120 230H180V356H120Z', className: 'scene-fill' }],
    lines,
    decor,
    photos: withFallbacks('winter-lantern', () => [
      { tag: 'path', d: 'M-19 -48H19V48H-19Z', className: 'photo-glow' },
      { tag: 'path', d: 'M0 4Q10 -8 0 -24Q-10 -8 0 4Z', className: 'gold soft-fill' }
    ])
  };
};

/* ---------------------------------------------------------- 壁炉 */

/** 壁炉上的圣诞袜：顶部挂在壁炉台前沿，底端略向一侧垂坠 */
function stockingShapes(): SceneShape[] {
  return [
    { tag: 'path', d: 'M-12 0H12V9H-12Z', className: 'paper-fill' },
    { tag: 'path', d: 'M-8 9V31Q-8 43 0 43Q9 43 9 33V25H3V33Q3 38 0 38Q-4 38 -4 31V9' },
    { tag: 'path', d: 'M-7 20H7M-7 26H6', className: 'gold' }
  ];
}

/** 壁炉台上的蜡烛：烛身纸色填充，烛火金色轻闪 */
function candleDecor(x: number, at: number): SceneDecor {
  return {
    at,
    mode: 'pop',
    sway: 'twinkle',
    transform: `translate(${x} 294)`,
    shapes: [
      { tag: 'circle', cx: 0, cy: -24, r: 11, className: 'hearth-glow' },
      { tag: 'path', d: 'M-3 0V-16H3V0Z', className: 'paper-fill' },
      { tag: 'path', d: 'M0 -16V-19' },
      { tag: 'path', d: 'M0 -21Q4 -26 0 -33Q-5 -26 0 -21Z', className: 'gold soft-fill' }
    ]
  };
}

export const winterHearth: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const stockingCount = int(rng, 1, 2);
  const stockingSides = sample(rng, [86, 214] as const, stockingCount);
  const logStyle = pick(rng, ['cross', 'parallel'] as const);
  const fireSize = range(rng, 0.9, 1.08, 2);
  const emberCount = int(rng, 2, 4);
  const mantelSpark = chance(rng, 0.7);

  const firebox = 'M104 422V352Q104 322 132 322H168Q196 322 196 352V422';

  const lines = [
    { d: 'M28 428H272', dur: 0.6 },
    { d: 'M86 424V300M214 424V300', dur: 0.9 },
    { d: 'M78 424H222', dur: 0.45 },
    { d: 'M90 294V174H210V294', dur: 1.0 },
    { d: 'M64 294H236V304H64Z', dur: 0.8 },
    { d: firebox, dur: 1.1 },
    { d: 'M104 212H122M178 212H196M104 188H116M184 188H196', dur: 0.45 },
    {
      d: logStyle === 'cross' ? 'M124 414L178 400M126 398L180 412' : 'M122 407L178 403M126 417L182 413',
      dur: 0.5
    }
  ];

  const decor: SceneDecor[] = [
    {
      at: 2.9,
      mode: 'fade',
      sway: 'twinkle',
      shapes: [{ tag: 'circle', cx: 150, cy: 390, r: 50, className: 'hearth-glow' }]
    },
    ...stockingSides.map((x, index) => ({
      at: 3.22 + index * 0.1,
      mode: 'pop' as const,
      sway: 'bell' as const,
      transform: `translate(${x} 304)`,
      shapes: stockingShapes()
    })),
    candleDecor(71, 3.32),
    candleDecor(229, 3.38),
    {
      at: 3.3,
      mode: 'pop',
      sway: 'float',
      transform: `translate(150 414) scale(${fireSize})`,
      shapes: [
        {
          tag: 'path',
          d: 'M0 0C-22 -6 -18 -28 -5 -40C-3 -52 8 -58 5 -70C22 -52 26 -18 0 0Z',
          className: 'gold soft-fill'
        },
        {
          tag: 'path',
          d: 'M0 0C-10 -4 -8 -19 0 -29C8 -19 10 -4 0 0Z',
          className: 'gold paper-fill'
        }
      ]
    },
    ...sample(
      rng,
      [
        [122, 352],
        [178, 348],
        [140, 334],
        [162, 328]
      ] as const,
      emberCount
    ).map(([x, y], index) => ({
      at: 3.5 + index * 0.08,
      mode: 'pop' as const,
      sway: 'twinkle' as const,
      transform: `translate(${x} ${y})`,
      shapes: [{ tag: 'path' as const, d: sparklePath(0, 0, range(rng, 3.2, 5)), className: 'gold' }]
    }))
  ];

  if (mantelSpark) {
    decor.push({
      at: 3.6,
      mode: 'pop',
      sway: 'twinkle',
      shapes: [
        { tag: 'path', d: sparklePath(76, 252, 4.2), className: 'gold' },
        { tag: 'path', d: sparklePath(224, 244, 4.8), className: 'gold' },
        { tag: 'path', d: sparklePath(224, 252 + 3, 2.4), className: 'gold' }
      ]
    });
  }

  return {
    label: '炉火正旺的壁炉与相框',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 96, ry: 5 },
    fills: [
      { d: 'M90 174H210V294H90Z', className: 'scene-fill' },
      { d: 'M64 294H236V304H64Z', className: 'paper-fill' },
      { d: `${firebox}Z`, className: 'hearth-fill' }
    ],
    lines,
    decor,
    photos: withFallbacks('winter-hearth', (anchor) => {
      if (anchor.shape === 'oval') {
        return [
          { tag: 'circle', cx: 0, cy: 0, r: 20, className: 'gold soft-fill' },
          { tag: 'path', d: starPath(0, 0, 10, 4, 5), className: 'gold' }
        ];
      }
      return [
        { tag: 'path', d: 'M-11 15V-2Q-11 -14 0 -14Q11 -14 11 -2V15Z', className: 'gold soft-fill' },
        { tag: 'path', d: 'M0 -6C-4 -2 -2 4 0 6C2 4 4 -2 0 -6Z', className: 'gold' }
      ];
    })
  };
};

/* ---------------------------------------------------------- 雪夜小镇 */

export const winterVillage: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const starCount = int(rng, 4, 6);
  const snowCount = int(rng, 3, 5);
  const smokeCount = int(rng, 2, 3);
  const hasMoon = chance(rng, 0.75);
  const hasFestoon = chance(rng, 0.7);

  const lines = [
    { d: 'M20 338L62 282L104 338', dur: 1.0 },
    { d: 'M28 331Q46 316 62 285Q78 316 96 331', dur: 0.7 },
    { d: 'M28 424V340H96V424', dur: 0.9 },
    { d: 'M79 322V292H90V326', dur: 0.5 },
    { d: 'M150 196L118 300H182Z', dur: 1.0 },
    { d: 'M126 424V300H174V424', dur: 0.9 },
    {
      d: 'M142 424V407Q142 399 150 399Q158 399 158 407V424M139 311H161V322Q150 331 139 322Z',
      dur: 0.7
    },
    { d: 'M150 196V178M141 184H159', dur: 0.45 },
    { d: 'M188 330L234 276L280 330', dur: 1.0 },
    { d: 'M196 323Q215 308 234 279Q253 308 272 323', dur: 0.7 },
    { d: 'M198 424V332H270V424', dur: 0.9 },
    { d: 'M206 318V290H218V323', dur: 0.5 },
    {
      d: 'M246 362H262V382H246ZM254 362V382M246 372H262M240 424V403Q240 395 248 395Q256 395 256 403V424',
      dur: 0.65
    },
    { d: 'M110 424V346Q110 336 121 336V342', dur: 0.55 },
    { d: 'M12 428H288M14 428Q32 419 54 425M246 428Q266 419 286 425', dur: 0.7 }
  ];

  if (hasFestoon) {
    lines.push({ d: 'M174 306Q186 326 198 334', dur: 0.45 });
  }

  const decor: SceneDecor[] = [
    ...sample(
      rng,
      [
        [32, 62],
        [86, 94],
        [122, 46],
        [190, 68],
        [270, 148],
        [24, 128],
        [176, 122]
      ] as const,
      starCount
    ).map(([x, y], index) => ({
      at: 2.5 + index * 0.07,
      mode: 'pop' as const,
      sway: 'twinkle' as const,
      transform: `translate(${x} ${y})`,
      shapes: [{ tag: 'path' as const, d: sparklePath(0, 0, range(rng, 3.4, 5.6)), className: 'gold' }]
    }))
  ];

  if (hasMoon) {
    decor.push({
      at: 2.35,
      mode: 'fade',
      sway: 'twinkle',
      shapes: [
        {
          tag: 'path',
          d: 'M238 62A22 22 0 1 0 266 106A18 18 0 0 1 238 62Z',
          className: 'gold moon-fill'
        }
      ]
    });
  }

  for (const [cx, topY] of [
    [84, 288],
    [212, 284]
  ] as const) {
    for (let i = 0; i < smokeCount; i++) {
      decor.push({
        at: 3.45 + i * 0.18,
        mode: 'fade',
        sway: 'cloud',
        transform: `translate(${cx + (i % 2 === 0 ? -2 : 3)} ${topY - i * 15})`,
        shapes: [{ tag: 'path', d: 'M0 0q-9 -9 0 -16q9 -7 0 -14', className: 'smoke' }]
      });
    }
  }

  decor.push({
    at: 3.3,
    mode: 'pop',
    sway: 'twinkle',
    transform: 'translate(121 347)',
    shapes: [
      { tag: 'circle', cx: 0, cy: 0, r: 11, className: 'photo-glow' },
      { tag: 'path', d: 'M-4 -5H4L5 5H-5Z', className: 'gold soft-fill' },
      { tag: 'circle', cx: 0, cy: 0, r: 1.8, className: 'gold-dot' }
    ]
  });

  if (hasFestoon) {
    decor.push(
      ...[
        [178, 312],
        [187, 322],
        [197, 332]
      ].map(([x, y], index) => ({
        at: 3.4 + index * 0.08,
        mode: 'pop' as const,
        sway: 'twinkle' as const,
        transform: `translate(${x} ${y})`,
        shapes: [
          { tag: 'circle' as const, cx: 0, cy: 0, r: 4.6, className: 'photo-glow' },
          { tag: 'circle' as const, cx: 0, cy: 0, r: 1.7, className: 'gold-dot' }
        ]
      }))
    );
  }

  decor.push(...snowDots(rng, snowCount, 3.55));

  return {
    label: '雪夜里亮着灯的小镇',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 126, ry: 5 },
    fills: [
      { d: 'M20 338L62 282L104 338Z', className: 'canopy-fill' },
      { d: 'M28 340H96V424H28Z', className: 'scene-fill' },
      { d: 'M150 196L118 300H182Z', className: 'canopy-fill' },
      { d: 'M126 300H174V424H126Z', className: 'scene-fill' },
      { d: 'M188 330L234 276L280 330Z', className: 'canopy-fill' },
      { d: 'M198 332H270V424H198Z', className: 'scene-fill' }
    ],
    lines,
    decor,
    photos: withFallbacks('winter-village', (anchor) => {
      if (anchor.shape === 'circle') {
        return [
          { tag: 'circle', cx: 0, cy: 0, r: Math.min(anchor.width, anchor.height) / 2 - 1, className: 'photo-glow' }
        ];
      }
      return [{ tag: 'path', d: 'M-15 -15H15V15H-15Z', className: 'photo-glow' }];
    })
  };
};
