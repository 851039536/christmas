import type { SceneBuilder, SceneDecor, SceneShape } from '../../../lib/sceneSpec';
import { chance, circlePath, grassTuft, range, sparklePath } from '../../../lib/sceneKit';
import { int, pick, sample } from '../../../lib/random';

const GROUND = 428;

function blossomShapes(petals: number, radius: number, petalRadius: number): SceneShape[] {
  const shapes: SceneShape[] = [];
  for (let i = 0; i < petals; i++) {
    const angle = (i / petals) * Math.PI * 2 - Math.PI / 2;
    shapes.push({
      tag: 'circle',
      cx: Math.cos(angle) * radius,
      cy: Math.sin(angle) * radius,
      r: petalRadius,
      className: 'gold'
    });
  }
  shapes.push({ tag: 'circle', cx: 0, cy: 0, r: petalRadius * 0.48, className: 'gold-dot' });
  return shapes;
}

function flowerShapes(kind: 'daisy' | 'tulip' | 'blossom'): SceneShape[] {
  if (kind === 'tulip') {
    return [
      { tag: 'path', d: 'M0 0C-9 -5 -11 -18 0 -24C11 -18 9 -5 0 0Z', className: 'gold' },
      { tag: 'path', d: 'M-2 0C-13 -5 -16 -14 -10 -20C-5 -16 -2 -8 -2 0Z', className: 'gold' },
      { tag: 'path', d: 'M2 0C13 -5 16 -14 10 -20C5 -16 2 -8 2 0Z', className: 'gold' }
    ];
  }
  if (kind === 'daisy') {
    return blossomShapes(8, 8, 4.4);
  }
  return blossomShapes(5, 6.5, 4.8);
}

function butterfly(rng: () => number, x: number, y: number, at: number): SceneDecor {
  const tilt = range(rng, -18, 18);
  return {
    at,
    mode: 'pop',
    sway: 'twinkle',
    transform: `translate(${x} ${y}) rotate(${tilt})`,
    shapes: [
      { tag: 'path', d: 'M0 0C-12 -12 -18 -2 -4 3C-14 8 -6 14 0 4', className: 'gold' },
      { tag: 'path', d: 'M0 0C12 -12 18 -2 4 3C14 8 6 14 0 4', className: 'gold' },
      { tag: 'path', d: 'M0 -3V5' }
    ]
  };
}

/* ---------------------------------------------------------- 花枝 */

const BRANCHES: ReadonlyArray<{ d: string; dur: number }> = [
  { d: 'M104 428C108 380 116 340 128 302C144 252 166 214 190 182C208 158 222 132 232 104', dur: 1.5 },
  { d: 'M150 246C138 222 122 208 102 198', dur: 0.7 },
  { d: 'M176 192C190 174 206 164 224 158', dur: 0.65 },
  { d: 'M128 302C116 292 102 288 88 290', dur: 0.5 },
  { d: 'M196 174C200 158 196 142 188 128', dur: 0.55 },
  { d: 'M232 104C238 92 246 86 258 84', dur: 0.4 },
  { d: 'M224 158C236 154 246 146 252 136', dur: 0.4 },
  { d: 'M102 198C92 190 80 188 68 192', dur: 0.4 },
  { d: 'M188 128C182 116 172 108 160 106', dur: 0.4 }
];

const BLOSSOM_SLOTS: ReadonlyArray<readonly [number, number, number]> = [
  [232, 104, 1],
  [224, 158, 0.86],
  [102, 198, 0.92],
  [188, 128, 0.74],
  [150, 246, 0.78],
  [88, 290, 0.62],
  [258, 84, 0.66],
  [68, 192, 0.58],
  [160, 106, 0.55],
  [252, 136, 0.5],
  [116, 300, 0.48]
];

const LEAF_SLOTS: ReadonlyArray<string> = [
  'M104 198q-10 -8 -18 -4q10 8 18 4',
  'M224 158q8 -12 20 -12q-6 12 -20 12',
  'M150 246q-12 2 -18 12q12 0 18 -12',
  'M232 104q6 -12 16 -14q-2 12 -16 14',
  'M128 302q-12 -2 -20 4q12 4 20 -4'
];

export const springBranch: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const blossomCount = int(rng, 8, 11);
  const blossoms = sample(rng, BLOSSOM_SLOTS, blossomCount).sort((a, b) => a[1] - b[1]);
  const leafCount = int(rng, 3, 5);
  const grassCount = int(rng, 4, 6);
  const butterflyCount = int(rng, 0, 2);

  const grassSlots: ReadonlyArray<readonly [number, number, number]> = [
    [56, 22, 4],
    [76, 18, 2],
    [198, 20, -4],
    [218, 16, -2],
    [132, 14, 4],
    [166, 14, -4],
    [100, 12, 2]
  ];
  const grasses = sample(rng, grassSlots, grassCount);

  const decor: SceneDecor[] = [
    ...blossoms.map(([x, y, scale], index) => ({
      at: 2.85 + index * 0.09,
      mode: 'pop' as const,
      sway: 'blossom' as const,
      transform: `translate(${x} ${y}) scale(${scale})`,
      shapes: blossomShapes(5, 6, 4.2)
    })),
    ...grasses.map(([x, h, lean], index) => ({
      at: 3.0 + index * 0.05,
      mode: 'fade' as const,
      sway: 'grass' as const,
      shapes: [{ tag: 'path' as const, d: grassTuft(x, h, lean), className: 'grass-line' }]
    })),
    ...sample(
      rng,
      [
        [54, 108],
        [246, 208],
        [116, 66],
        [214, 70]
      ] as const,
      butterflyCount
    ).map(([x, y], index) => butterfly(rng, x, y, 3.25 + index * 0.12))
  ];

  return {
    label: '开满花朵的春日花枝',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 76, ry: 4.5 },
    lines: [
      ...BRANCHES,
      ...LEAF_SLOTS.slice(0, leafCount).map((d) => ({ d, dur: 0.4 })),
      { d: 'M20 428Q42 422 64 426', dur: 0.4 },
      { d: 'M236 428Q258 422 282 426', dur: 0.4 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 瓶插花束 */

const BOUQUET_SLOTS: ReadonlyArray<readonly [number, number, number]> = [
  [150, 100, 1],
  [104, 142, 0.92],
  [198, 136, 0.92],
  [76, 208, 0.8],
  [224, 204, 0.8],
  [120, 214, 0.76],
  [180, 212, 0.76]
];

export const springBouquet: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const count = int(rng, 5, 7);
  const flowers = sample(rng, BOUQUET_SLOTS, count).sort((a, b) => a[1] - b[1]);
  const kinds = ['daisy', 'tulip', 'blossom'] as const;
  const ribbon = pick(rng, ['bow', 'band'] as const);
  const butterflyCount = int(rng, 0, 1);

  const stems: string[] = [];
  const leaves: string[] = [];
  const decor: SceneDecor[] = [];

  flowers.forEach(([x, y, scale], index) => {
    const midX = 150 + (x - 150) * 0.45;
    const midY = 318 + (y - 318) * 0.42;
    stems.push(`M${150 + (index % 3) * 2 - 2} 332Q${midX.toFixed(1)} ${midY.toFixed(1)} ${x} ${y}`);
    const lx = midX + (x < 150 ? -10 : 10);
    const ly = midY + 8;
    leaves.push(`M${lx.toFixed(1)} ${ly.toFixed(1)}q${x < 150 ? -12 : 12} -10 ${x < 150 ? -16 : 16} 2q-8 6 ${x < 150 ? 16 : -16} -2`);
    decor.push({
      at: 2.9 + index * 0.1,
      mode: 'pop',
      sway: 'blossom',
      transform: `translate(${x} ${y}) scale(${scale})`,
      shapes: flowerShapes(kinds[(index + int(rng, 0, 2)) % kinds.length])
    });
  });

  decor.push({
    at: 3.25,
    mode: 'pop',
    sway: 'twinkle',
    transform: 'translate(150 366)',
    shapes:
      ribbon === 'bow'
        ? [
            { tag: 'path', d: 'M0 0C-10 -12 -22 -4 -4 2C-12 10 -2 14 0 2', className: 'gold' },
            { tag: 'path', d: 'M0 0C10 -12 22 -4 4 2C12 10 2 14 0 2', className: 'gold' },
            { tag: 'path', d: 'M0 2Q-8 16 -12 26M0 2Q8 16 12 26', className: 'gold' }
          ]
        : [{ tag: 'path', d: 'M-18 0Q0 6 18 0', className: 'gold' }]
  });

  decor.push({
    at: 3.4,
    mode: 'pop',
    sway: 'twinkle',
    transform: 'translate(150 326)',
    shapes: [{ tag: 'path', d: 'M0 0C-8 -8 -14 -2 -2 2C-8 8 -2 10 0 2', className: 'gold' }]
  });

  for (let i = 0; i < butterflyCount; i++) {
    decor.push(butterfly(rng, i === 0 ? 236 : 62, i === 0 ? 118 : 178, 3.45 + i * 0.1));
  }

  return {
    label: '插在花瓶里的春日花束',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 58, ry: 4.5 },
    fills: [
      {
        d: 'M124 332H176L168 394Q164 420 150 422Q136 420 132 394Z',
        className: 'scene-fill'
      }
    ],
    lines: [
      { d: 'M124 332H176L168 394Q164 420 150 422Q136 420 132 394Z', dur: 1.1 },
      { d: 'M120 326H180', dur: 0.4 },
      { d: 'M126 332H174', dur: 0.4 },
      { d: 'M132 372Q150 380 168 372', dur: 0.4 },
      ...stems.map((d) => ({ d, dur: 0.7 })),
      ...leaves.map((d) => ({ d, dur: 0.35 })),
      { d: 'M44 428Q70 422 96 426', dur: 0.4 },
      { d: 'M206 428Q230 422 258 426', dur: 0.4 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 花树 */

const TREE_CANOPY =
  'M150 98C172 98 190 108 204 124C222 120 238 136 232 156C246 172 238 196 218 204C216 224 194 238 174 230C160 246 134 248 120 232C100 238 82 222 86 202C70 190 70 164 86 150C82 130 100 114 118 120C130 106 140 98 150 98Z';

const TREE_BLOSSOM_SLOTS: ReadonlyArray<readonly [number, number, number]> = [
  [112, 142, 0.9],
  [150, 124, 1],
  [188, 142, 0.9],
  [94, 184, 0.8],
  [132, 180, 0.86],
  [170, 180, 0.86],
  [206, 184, 0.8],
  [114, 220, 0.76],
  [150, 226, 0.8],
  [188, 220, 0.76],
  [150, 168, 0.7],
  [78, 152, 0.62],
  [222, 152, 0.62]
];

export const springTree: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const blossomCount = int(rng, 9, 12);
  const blossoms = sample(rng, TREE_BLOSSOM_SLOTS, blossomCount).sort((a, b) => a[1] - b[1]);
  const fallenCount = int(rng, 5, 8);
  const hasBird = chance(rng, 0.55);
  const grassCount = int(rng, 3, 5);

  const fallenSlots: ReadonlyArray<readonly [number, number]> = [
    [56, 414],
    [82, 420],
    [106, 410],
    [196, 412],
    [222, 420],
    [246, 410],
    [132, 422],
    [172, 418]
  ];
  const grassSlots: ReadonlyArray<readonly [number, number, number]> = [
    [48, 18, -4],
    [70, 14, -2],
    [216, 16, 4],
    [240, 18, 2],
    [256, 12, 4]
  ];

  const decor: SceneDecor[] = [
    ...blossoms.map(([x, y, scale], index) => ({
      at: 3.05 + index * 0.07,
      mode: 'pop' as const,
      sway: 'blossom' as const,
      transform: `translate(${x} ${y}) scale(${scale})`,
      shapes: blossomShapes(5, 6.5, 4.4)
    })),
    ...sample(rng, fallenSlots, fallenCount).map(([x, y], index) => ({
      at: 3.45 + index * 0.05,
      mode: 'fade' as const,
      sway: 'twinkle' as const,
      transform: `translate(${x} ${y}) rotate(${range(rng, -40, 40)})`,
      shapes: [{ tag: 'circle' as const, cx: 0, cy: 0, r: range(rng, 2.2, 3.2), className: 'gold' }]
    })),
    ...sample(rng, grassSlots, grassCount).map(([x, h, lean], index) => ({
      at: 3.35 + index * 0.05,
      mode: 'fade' as const,
      sway: 'grass' as const,
      shapes: [{ tag: 'path' as const, d: grassTuft(x, h, lean), className: 'grass-line' }]
    }))
  ];

  if (hasBird) {
    decor.push({
      at: 3.6,
      mode: 'pop',
      sway: 'twinkle',
      transform: 'translate(224 108)',
      shapes: [{ tag: 'path', d: 'M0 0Q6 -7 12 -1Q18 -7 24 0', className: 'gold' }]
    });
  }

  return {
    label: '开满粉色花朵的春日花树',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 84, ry: 5 },
    fills: [{ d: TREE_CANOPY, className: 'canopy-fill' }],
    lines: [
      { d: TREE_CANOPY, dur: 1.5 },
      { d: 'M150 428Q142 388 148 352Q154 318 150 288', dur: 1.2 },
      { d: 'M148 338Q126 306 108 282', dur: 0.6 },
      { d: 'M152 338Q174 306 192 282', dur: 0.6 },
      { d: 'M150 310Q150 272 150 240', dur: 0.5 },
      { d: 'M150 394Q136 380 124 374', dur: 0.4 },
      { d: 'M150 390Q164 376 176 370', dur: 0.4 },
      { d: 'M30 428Q52 422 76 426', dur: 0.4 },
      { d: 'M224 428Q250 422 276 426', dur: 0.4 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 纸鸢 */

function rotatePoint(
  x: number,
  y: number,
  cx: number,
  cy: number,
  degrees: number
): [number, number] {
  const rad = (degrees * Math.PI) / 180;
  const dx = x - cx;
  const dy = y - cy;
  return [cx + dx * Math.cos(rad) - dy * Math.sin(rad), cy + dx * Math.sin(rad) + dy * Math.cos(rad)];
}

function cloudPath(x: number, y: number, s: number): string {
  return `M${x} ${y}q${8 * s} ${-15 * s} ${26 * s} ${-14 * s}q${7 * s} ${-11 * s} ${21 * s} ${-10 * s}q${16 * s} 0 ${21 * s} ${13 * s}q${15 * s} 2 ${15 * s} ${11 * s}`;
}

export const springKite: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const cx = range(rng, 138, 188);
  const cy = range(rng, 116, 158);
  const tilt = range(rng, -18, 18);
  const halfW = range(rng, 44, 54);
  const halfH = range(rng, 58, 70);
  const tailDir = chance(rng, 0.5) ? 1 : -1;
  const bowCount = int(rng, 3, 5);
  const cloudCount = int(rng, 1, 3);
  const birdCount = int(rng, 1, 2);

  const top = rotatePoint(cx, cy - halfH, cx, cy, tilt);
  const right = rotatePoint(cx + halfW, cy, cx, cy, tilt);
  const bottom = rotatePoint(cx, cy + halfH, cx, cy, tilt);
  const left = rotatePoint(cx - halfW, cy, cx, cy, tilt);
  const f = (n: number) => n.toFixed(1);

  const tailEndX = bottom[0] + tailDir * range(rng, 36, 58);
  const tailEndY = Math.min(410, bottom[1] + range(rng, 96, 132));
  const tailMidX = bottom[0] + tailDir * range(rng, 4, 20);
  const tailMidY = bottom[1] + (tailEndY - bottom[1]) * 0.45;

  const bows: SceneDecor[] = [];
  for (let i = 1; i <= bowCount; i++) {
    const t = i / (bowCount + 1);
    const x = (1 - t) * (1 - t) * bottom[0] + 2 * (1 - t) * t * tailMidX + t * t * tailEndX;
    const y = (1 - t) * (1 - t) * bottom[1] + 2 * (1 - t) * t * tailMidY + t * t * tailEndY;
    bows.push({
      at: 3.15 + i * 0.1,
      mode: 'pop',
      sway: 'twinkle',
      transform: `translate(${f(x)} ${f(y)}) rotate(${range(rng, -20, 20)})`,
      shapes: [
        { tag: 'path', d: 'M0 0L-9 -5V5Z', className: 'gold' },
        { tag: 'path', d: 'M0 0L9 -5V5Z', className: 'gold' }
      ]
    });
  }

  const cloudSlots: ReadonlyArray<readonly [number, number, number]> = [
    [36, 92, 1],
    [206, 70, 0.8],
    [42, 200, 0.7]
  ];

  const decor: SceneDecor[] = [
    ...bows,
    ...sample(rng, cloudSlots, cloudCount).map(([x, y, s], index) => ({
      at: 3.3 + index * 0.15,
      mode: 'fade' as const,
      sway: 'cloud' as const,
      shapes: [{ tag: 'path' as const, d: cloudPath(x, y, s), className: 'cloud-line' }]
    })),
    ...sample(
      rng,
      [
        [64, 150],
        [234, 188],
        [104, 246],
        [206, 252]
      ] as const,
      birdCount
    ).map(([x, y], index) => ({
      at: 3.45 + index * 0.12,
      mode: 'pop' as const,
      sway: 'gull' as const,
      transform: `translate(${x} ${y})`,
      shapes: [{ tag: 'path' as const, d: 'M0 0Q7 -7 14 0Q21 -7 28 0', className: 'gold' }]
    }))
  ];

  return {
    label: '飘在春日山丘上空的纸鸢',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 100, ry: 4.5 },
    fills: [{ d: `M${f(top[0])} ${f(top[1])}L${f(right[0])} ${f(right[1])}L${f(bottom[0])} ${f(bottom[1])}L${f(left[0])} ${f(left[1])}Z`, className: 'canopy-fill' }],
    lines: [
      {
        d: `M${f(top[0])} ${f(top[1])}L${f(right[0])} ${f(right[1])}L${f(bottom[0])} ${f(bottom[1])}L${f(left[0])} ${f(left[1])}Z`,
        dur: 1.0
      },
      { d: `M${f(top[0])} ${f(top[1])}L${f(bottom[0])} ${f(bottom[1])}M${f(left[0])} ${f(left[1])}L${f(right[0])} ${f(right[1])}`, dur: 0.6 },
      {
        d: `M${f(cx)} ${f(cy)}L${f(rotatePoint(cx - halfW * 0.5, cy - halfH * 0.5, cx, cy, tilt)[0])} ${f(
          rotatePoint(cx - halfW * 0.5, cy - halfH * 0.5, cx, cy, tilt)[1]
        )}`,
        dur: 0.4
      },
      { d: `M${f(bottom[0])} ${f(bottom[1])}Q${f(tailMidX)} ${f(tailMidY)} ${f(tailEndX)} ${f(tailEndY)}`, dur: 0.8 },
      { d: `M${f(bottom[0])} ${f(bottom[1])}Q${f(bottom[0] - 24)} ${f(bottom[1] + 90)} 94 408`, dur: 0.9 },
      { d: 'M14 428Q78 386 150 412Q222 438 286 394', dur: 1.1 },
      { d: 'M18 428Q72 404 130 420', dur: 0.7 },
      { d: 'M230 428Q258 420 286 424', dur: 0.5 },
      { d: grassTuft(58, 18, -2), dur: 0.35 },
      { d: grassTuft(238, 16, 2), dur: 0.35 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 柳枝与燕子 */

function quadPoint(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  t: number
): [number, number] {
  const u = 1 - t;
  return [
    u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
    u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]
  ];
}

export const springWillow: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const strandCount = int(rng, 7, 9);
  const leafStep = pick(rng, [0.13, 0.16, 0.19] as const);
  const swallowCount = int(rng, 2, 3);
  const hasSun = chance(rng, 0.55);

  const main = 'M10 72Q78 28 150 58Q222 86 290 44';
  const strandPaths: string[] = [];
  const leafPaths: string[] = [];

  for (let i = 0; i < strandCount; i++) {
    const t = (i + 0.7) / (strandCount + 0.4);
    const [sx, sy] = quadPoint([10, 72], [78, 28], [150, 58], Math.min(t * 2, 1));
    const [sx2, sy2] =
      t <= 0.5
        ? [sx, sy]
        : quadPoint([150, 58], [222, 86], [290, 44], (t - 0.5) * 2);
    const bx = t <= 0.5 ? sx : sx2;
    const by = t <= 0.5 ? sy : sy2;
    const len = range(rng, 96, 180);
    const sway = range(rng, -18, 18);
    const p0: [number, number] = [bx, by];
    const p1: [number, number] = [bx + sway, by + len * 0.55];
    const p2: [number, number] = [bx + sway * 1.6, by + len];
    strandPaths.push(`M${bx.toFixed(1)} ${by.toFixed(1)}Q${p1[0].toFixed(1)} ${p1[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`);
    for (let s = 0.16; s <= 0.92; s += leafStep) {
      const [lx, ly] = quadPoint(p0, p1, p2, s);
      const side = (Math.round(s * 100) + i) % 2 === 0 ? 1 : -1;
      leafPaths.push(`M${lx.toFixed(1)} ${ly.toFixed(1)}q${side * 6} -2 ${side * 9} 3`);
    }
  }

  const decor: SceneDecor[] = [
    ...sample(
      rng,
      [
        [56, 236],
        [118, 276],
        [196, 250],
        [236, 316]
      ] as const,
      swallowCount
    ).map(([x, y], index) => ({
      at: 3.2 + index * 0.12,
      mode: 'pop' as const,
      sway: 'gull' as const,
      transform: `translate(${x} ${y}) rotate(${range(rng, -12, 12)})`,
      shapes: [
        { tag: 'path' as const, d: 'M0 0Q8 -9 16 0Q24 -9 32 0', className: 'gold' },
        { tag: 'path' as const, d: 'M16 0L22 8M16 0L10 8' }
      ]
    }))
  ];

  if (hasSun) {
    decor.push({
      at: 3.05,
      mode: 'sun',
      transform: 'translate(240 100)',
      shapes: [
        { tag: 'circle', cx: 0, cy: 0, r: 18, className: 'gold' },
        ...Array.from({ length: 8 }, (_, i) => {
          const angle = (i / 8) * Math.PI * 2;
          return {
            tag: 'line' as const,
            x1: Math.cos(angle) * 25,
            y1: Math.sin(angle) * 25,
            x2: Math.cos(angle) * 32,
            y2: Math.sin(angle) * 32,
            className: 'gold'
          };
        })
      ]
    });
  }

  return {
    label: '垂柳枝条间飞过的燕子',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 96, ry: 4.5 },
    fills: [{ d: 'M22 406Q150 394 278 406L278 428L22 428Z', className: 'scene-fill' }],
    lines: [
      { d: main, dur: 1.2 },
      { d: strandPaths.join(''), dur: 1.8 },
      { d: leafPaths.join(''), dur: 1.4 },
      { d: 'M22 406Q150 394 278 406', dur: 0.9 },
      { d: 'M50 420Q82 414 114 418M186 418Q218 414 250 420', dur: 0.5 },
      { d: grassTuft(46, 20, -2), dur: 0.35 },
      { d: grassTuft(252, 18, 2), dur: 0.35 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 蘑菇小景 */

export const springMushroom: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const spotCount = int(rng, 4, 7);
  const smallCount = int(rng, 1, 3);
  const hasButterfly = chance(rng, 0.6);
  const hasLadybug = chance(rng, 0.55);
  const grassCount = int(rng, 4, 6);

  const cap = 'M82 262Q82 196 150 196Q218 196 218 262Q180 274 150 274Q120 274 82 262Z';
  const stem = 'M132 272Q126 332 118 396H172Q164 332 158 272';

  const spotSlots: ReadonlyArray<readonly [number, number, number]> = [
    [108, 242, 6],
    [138, 220, 7],
    [176, 222, 6.5],
    [198, 248, 5],
    [150, 250, 5.5],
    [96, 222, 4],
    [128, 256, 4],
    [166, 256, 4.5]
  ];

  const smallSlots: ReadonlyArray<readonly [number, number, number]> = [
    [66, 384, 0.85],
    [238, 390, 0.8],
    [88, 408, 0.55]
  ];

  const grassSlots: ReadonlyArray<readonly [number, number, number]> = [
    [44, 20, -4],
    [68, 16, -2],
    [214, 18, 4],
    [244, 22, 2],
    [96, 14, 2],
    [204, 12, -2]
  ];

  const decor: SceneDecor[] = [
    ...sample(rng, spotSlots, spotCount).map(([cx, cy, r], index) => ({
      at: 3.1 + index * 0.06,
      mode: 'pop' as const,
      sway: 'twinkle' as const,
      shapes: [{ tag: 'circle' as const, cx, cy, r, className: 'gold gold-fill' }]
    })),
    ...sample(rng, smallSlots, smallCount).map(([x, y, s], index) => ({
      at: 3.35 + index * 0.1,
      mode: 'pop' as const,
      sway: 'blossom' as const,
      transform: `translate(${x} ${y}) scale(${s})`,
      shapes: [
        { tag: 'path' as const, d: 'M-8 0Q-10 22 -6 38H6Q10 22 8 0Z', className: 'paper-fill' },
        { tag: 'path' as const, d: 'M-24 -2Q-24 -26 0 -26Q24 -26 24 -2Q12 4 0 4Q-12 4 -24 -2Z', className: 'canopy-fill' },
        { tag: 'circle' as const, cx: -7, cy: -14, r: 3, className: 'gold-dot' }
      ]
    })),
    ...sample(rng, grassSlots, grassCount).map(([x, h, lean], index) => ({
      at: 3.25 + index * 0.05,
      mode: 'fade' as const,
      sway: 'grass' as const,
      shapes: [{ tag: 'path' as const, d: grassTuft(x, h, lean), className: 'grass-line' }]
    }))
  ];

  if (hasButterfly) {
    decor.push(butterfly(rng, 236, 150, 3.45));
  }
  if (hasLadybug) {
    decor.push({
      at: 3.55,
      mode: 'pop',
      sway: 'twinkle',
      transform: 'translate(212 414)',
      shapes: [
        { tag: 'ellipse', cx: 0, cy: 0, rx: 7, ry: 5, className: 'gold soft-fill' },
        { tag: 'circle', cx: -3, cy: -1, r: 1.3, className: 'ink-dot' },
        { tag: 'circle', cx: 3, cy: 1, r: 1.3, className: 'ink-dot' }
      ]
    });
  }

  return {
    label: '草地上的蘑菇与小花',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 104, ry: 5 },
    fills: [
      { d: cap, className: 'canopy-fill' },
      { d: `${stem}Z`, className: 'paper-fill' }
    ],
    lines: [
      { d: cap, dur: 1.2 },
      { d: 'M108 264Q120 252 132 264M132 266Q150 250 168 266M168 264Q180 252 194 264', dur: 0.5 },
      { d: stem, dur: 0.9 },
      { d: 'M124 396H166', dur: 0.4 },
      { d: 'M44 428Q66 420 88 424Q98 426 106 428', dur: 0.45 },
      { d: 'M196 428Q214 420 238 424Q258 426 272 428', dur: 0.45 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 风车与郁金香 */

/** 一枝郁金香：茎、叶与三瓣花冠都以根部 (0, 0) 为原点，方便整株缩放 */
function tulipShapes(h: number, leafSide: number): SceneShape[] {
  const lx = leafSide * 12;
  const f = (n: number) => n.toFixed(1);
  return [
    { tag: 'path', d: `M0 0Q-3 ${f(-h * 0.45)} 0 ${f(-h)}` },
    {
      tag: 'path',
      d: `M0 ${f(-h * 0.3)}Q${f(lx)} ${f(-h * 0.5)} ${f(lx * 0.9)} ${f(-h * 0.78)}Q${f(lx * 0.4)} ${f(-h * 0.58)} 0 ${f(-h * 0.42)}Z`,
      className: 'canopy-fill'
    },
    {
      tag: 'path',
      d: `M0 ${f(-h)}C-9 ${f(-h - 5)} -11 ${f(-h - 18)} 0 ${f(-h - 24)}C11 ${f(-h - 18)} 9 ${f(-h - 5)} 0 ${f(-h)}Z`,
      className: 'gold'
    },
    {
      tag: 'path',
      d: `M-2 ${f(-h)}C-13 ${f(-h - 5)} -16 ${f(-h - 14)} -10 ${f(-h - 20)}C-5 ${f(-h - 16)} -2 ${f(-h - 8)} -2 ${f(-h)}Z`,
      className: 'gold'
    },
    {
      tag: 'path',
      d: `M2 ${f(-h)}C13 ${f(-h - 5)} 16 ${f(-h - 14)} 10 ${f(-h - 20)}C5 ${f(-h - 16)} 2 ${f(-h - 8)} 2 ${f(-h)}Z`,
      className: 'gold'
    }
  ];
}

/** 四片风车叶片：绕原点旋转四次复制，整体放进一个可慢转的装饰组 */
function windmillBladeShapes(len: number): SceneShape[] {
  const shapes: SceneShape[] = [];
  const f = (p: readonly [number, number]) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  for (let k = 0; k < 4; k++) {
    const deg = k * 90;
    const rp = (x: number, y: number) => rotatePoint(x, y, 0, 0, deg);
    shapes.push({ tag: 'path', d: `M${f(rp(4, 0))}L${f(rp(len, 0))}` });
    const sail = [rp(len * 0.26, -10), rp(len * 0.88, -10), rp(len * 0.88, 7), rp(len * 0.26, 7)];
    shapes.push({ tag: 'path', d: `M${sail.map(f).join('L')}Z`, className: 'paper-fill' });
    const lattice = [
      `M${f(rp(len * 0.26, -2))}L${f(rp(len * 0.88, -2))}`,
      ...[0.42, 0.58, 0.74].map((t) => `M${f(rp(len * t, -10))}L${f(rp(len * t, 7))}`)
    ].join('');
    shapes.push({ tag: 'path', d: lattice, className: 'gold vein' });
  }
  return shapes;
}

export const springWindmill: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const hubX = range(rng, 184, 198, 1);
  const hubY = range(rng, 238, 250, 1);
  const bladeLen = range(rng, 58, 66, 1);
  const tulipCount = int(rng, 5, 6);
  const cloudCount = int(rng, 1, 3);
  const birdCount = int(rng, 1, 2);
  const grassCount = int(rng, 2, 3);
  const hasButterfly = chance(rng, 0.65);

  const tower = `M${(hubX - 28).toFixed(1)} 414L${(hubX - 11).toFixed(1)} ${(hubY + 2).toFixed(1)}H${(hubX + 11).toFixed(1)}L${(hubX + 28).toFixed(1)} 414Z`;
  const cap = `M${(hubX - 14).toFixed(1)} ${(hubY + 2).toFixed(1)}Q${hubX.toFixed(1)} ${(hubY - 28).toFixed(1)} ${(hubX + 14).toFixed(1)} ${(hubY + 2).toFixed(1)}Z`;

  const tulips: SceneDecor[] = sample(rng, [34, 58, 84, 108, 132, 150] as const, tulipCount)
    .sort((a, b) => a - b)
    .map((x, index) => {
      const h = range(rng, 46, 76, 1);
      const scale = range(rng, 0.78, 1.0, 2);
      return {
        at: 3.25 + index * 0.07,
        mode: 'pop' as const,
        sway: 'blossom' as const,
        transform: `translate(${x} 426) scale(${scale})`,
        shapes: tulipShapes(h, index % 2 === 0 ? 1 : -1)
      };
    });

  const clouds = sample(
    rng,
    [
      [26, 86, 0.8],
      [104, 56, 0.55],
      [232, 68, 0.64],
      [198, 124, 0.45]
    ] as const,
    cloudCount
  ).map(([x, y, s], index) => ({
    at: 2.25 + index * 0.14,
    mode: 'fade' as const,
    sway: 'cloud' as const,
    transform: `translate(${x} ${y}) scale(${s})`,
    shapes: [{ tag: 'path' as const, d: cloudPath(0, 0, 1), className: 'cloud-line' }]
  }));

  const birds = sample(
    rng,
    [
      [82, 148],
      [156, 112],
      [236, 176]
    ] as const,
    birdCount
  ).map(([x, y], index) => ({
    at: 2.7 + index * 0.12,
    mode: 'pop' as const,
    sway: 'gull' as const,
    transform: `translate(${x} ${y})`,
    shapes: [{ tag: 'path' as const, d: 'M0 0q5 -7 10 0q5 -7 10 0', className: 'gold' }]
  }));

  const decor: SceneDecor[] = [
    {
      at: 3.12,
      mode: 'pop',
      sway: 'spin',
      transform: `translate(${hubX.toFixed(1)} ${hubY.toFixed(1)})`,
      shapes: [
        ...windmillBladeShapes(bladeLen),
        { tag: 'circle', cx: 0, cy: 0, r: 4.2, className: 'gold soft-fill' }
      ]
    },
    ...tulips,
    ...clouds,
    ...birds,
    ...sample(
      rng,
      [
        [24, 22, -3],
        [54, 14, -2],
        [156, 18, 3],
        [248, 20, 3],
        [272, 14, 2]
      ] as const,
      grassCount
    ).map(([x, h, lean], index) => ({
      at: 3.3 + index * 0.05,
      mode: 'fade' as const,
      sway: 'grass' as const,
      shapes: [{ tag: 'path' as const, d: grassTuft(x, h, lean), className: 'grass-line' }]
    }))
  ];

  if (hasButterfly) {
    decor.push(butterfly(rng, 92, 208, 3.5));
  }

  return {
    label: '风车与盛开的郁金香',
    flip,
    shadow: { cx: hubX, cy: GROUND, rx: 84, ry: 5 },
    fills: [
      { d: tower, className: 'scene-fill' },
      { d: cap, className: 'canopy-fill' }
    ],
    lines: [
      { d: 'M14 428Q52 418 96 424Q150 414 204 420Q248 424 286 416', dur: 1.2 },
      { d: tower, dur: 1.0 },
      { d: cap, dur: 0.7 },
      { d: `M${(hubX - 17).toFixed(1)} ${(hubY + 26).toFixed(1)}H${(hubX + 17).toFixed(1)}`, dur: 0.45 },
      {
        d: `M${(hubX - 6).toFixed(1)} 414V392Q${(hubX - 6).toFixed(1)} 384 ${hubX.toFixed(1)} 384Q${(hubX + 6).toFixed(1)} 384 ${(hubX + 6).toFixed(1)} 392V414`,
        dur: 0.7
      },
      { d: circlePath(hubX, hubY + 46, 5), dur: 0.4 },
      { d: `M${(hubX - 34).toFixed(1)} 414H${(hubX + 34).toFixed(1)}`, dur: 0.5 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 春溪纸船 */

export const springBoat: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const cx = range(rng, 146, 176, 1);
  const wy = range(rng, 380, 388, 1);
  const blossomCount = int(rng, 4, 6);
  const petalCount = int(rng, 4, 6);
  const cloudCount = int(rng, 1, 2);
  const birdCount = int(rng, 1, 2);
  const grassCount = int(rng, 3, 4);
  const hasButterfly = chance(rng, 0.65);
  const f = (n: number) => n.toFixed(1);

  const blossomSlots: ReadonlyArray<readonly [number, number, number]> = [
    [34, 36, 0.72],
    [62, 44, 0.86],
    [92, 54, 0.78],
    [122, 62, 0.7],
    [132, 82, 0.62],
    [76, 28, 0.6]
  ];

  const decor: SceneDecor[] = [
    ...sample(rng, blossomSlots, blossomCount)
      .sort((a, b) => a[1] - b[1])
      .map(([x, y, scale], index) => ({
        at: 2.9 + index * 0.08,
        mode: 'pop' as const,
        sway: 'blossom' as const,
        transform: `translate(${x} ${y}) scale(${scale})`,
        shapes: [
          ...blossomShapes(5, 6, 4.2),
          { tag: 'path' as const, d: 'M2 2q10 -3 16 3q-10 3 -16 -3Z', className: 'canopy-fill' }
        ]
      })),
    ...sample(
      rng,
      [
        [212, 60, 0.7],
        [128, 36, 0.5],
        [238, 118, 0.5]
      ] as const,
      cloudCount
    ).map(([x, y, s], index) => ({
      at: 2.2 + index * 0.14,
      mode: 'fade' as const,
      sway: 'cloud' as const,
      transform: `translate(${x} ${y}) scale(${s})`,
      shapes: [{ tag: 'path' as const, d: cloudPath(0, 0, 1), className: 'cloud-line' }]
    })),
    ...sample(
      rng,
      [
        [196, 138],
        [232, 96],
        [114, 118]
      ] as const,
      birdCount
    ).map(([x, y], index) => ({
      at: 2.65 + index * 0.12,
      mode: 'pop' as const,
      sway: 'gull' as const,
      transform: `translate(${x} ${y})`,
      shapes: [{ tag: 'path' as const, d: 'M0 0q5 -7 10 0q5 -7 10 0', className: 'gold' }]
    })),
    {
      at: 3.05,
      mode: 'fade',
      sway: 'float',
      shapes: [
        {
          tag: 'path',
          d: `M${f(cx - 44)} ${f(wy + 32)}q16 -5 32 0M${f(cx + 6)} ${f(wy + 24)}q14 -4 28 0`,
          className: 'gold vein'
        }
      ]
    },
    ...sample(
      rng,
      [
        [68, 402],
        [94, 416],
        [cx - 52, wy + 12],
        [cx + 46, wy + 18],
        [226, 410],
        [252, 390],
        [190, 420],
        [54, 388]
      ] as const,
      petalCount
    ).map(([x, y], index) => ({
      at: 3.3 + index * 0.07,
      mode: 'pop' as const,
      sway: 'float' as const,
      transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${range(rng, -24, 24, 1)})`,
      shapes: [{ tag: 'ellipse' as const, cx: 0, cy: 0, rx: 4.2, ry: 2.2, className: 'gold soft-fill' }]
    })),
    ...sample(
      rng,
      [
        [cx + 58, wy + 28],
        [78, 394],
        [232, 382],
        [cx - 26, wy + 38]
      ] as const,
      2
    ).map(([x, y], index) => ({
      at: 3.42 + index * 0.1,
      mode: 'pop' as const,
      sway: 'twinkle' as const,
      transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})`,
      shapes: [{ tag: 'path' as const, d: sparklePath(0, 0, range(rng, 3.4, 5.2)), className: 'gold' }]
    })),
    ...sample(
      rng,
      [
        [18, 18, -3],
        [34, 14, -2],
        [266, 18, 3],
        [282, 14, 2]
      ] as const,
      grassCount
    ).map(([x, h, lean], index) => ({
      at: 3.2 + index * 0.05,
      mode: 'fade' as const,
      sway: 'grass' as const,
      shapes: [{ tag: 'path' as const, d: grassTuft(x, h, lean), className: 'grass-line' }]
    }))
  ];

  if (hasButterfly) {
    decor.push(butterfly(rng, 224, 188, 3.6));
  }

  return {
    label: '春溪上漂着的小纸船',
    flip,
    shadow: { cx, cy: GROUND, rx: 78, ry: 4.5 },
    fills: [
      { d: 'M0 428V388Q80 372 152 382Q224 390 300 374V428Z', className: 'stream-fill' },
      { d: 'M0 428V406Q22 410 32 428Z', className: 'canopy-fill' },
      { d: 'M300 428V406Q278 410 268 428Z', className: 'canopy-fill' },
      { d: `M${f(cx)} ${f(wy - 42)}L${f(cx - 20)} ${f(wy)}H${f(cx + 20)}Z`, className: 'paper-fill' },
      {
        d: `M${f(cx - 38)} ${f(wy)}L${f(cx - 22)} ${f(wy + 16)}H${f(cx + 22)}L${f(cx + 38)} ${f(wy)}Z`,
        className: 'paper-fill'
      }
    ],
    lines: [
      { d: 'M10 390Q82 372 154 382Q224 390 292 374', dur: 1.2 },
      { d: 'M10 428Q16 412 34 408Q24 420 22 428', dur: 0.5 },
      { d: 'M288 428Q280 414 264 410Q272 420 274 428', dur: 0.5 },
      { d: 'M8 30Q44 40 84 50Q116 58 138 82', dur: 1.2 },
      { d: 'M44 40Q58 28 76 26M86 51Q104 44 122 48M112 59Q116 74 108 88', dur: 0.6 },
      { d: `M${f(cx)} ${f(wy - 42)}L${f(cx - 20)} ${f(wy)}H${f(cx + 20)}Z`, dur: 1.0 },
      { d: `M${f(cx)} ${f(wy - 42)}V${f(wy)}`, dur: 0.5 },
      {
        d: `M${f(cx - 38)} ${f(wy)}L${f(cx - 22)} ${f(wy + 16)}H${f(cx + 22)}L${f(cx + 38)} ${f(wy)}Z`,
        dur: 0.9
      },
      { d: `M${f(cx - 12)} ${f(wy)}L${f(cx)} ${f(wy + 16)}L${f(cx + 12)} ${f(wy)}`, dur: 0.45 },
      {
        d: `M${f(cx - 52)} ${f(wy + 6)}q10 -4 20 0M${f(cx + 32)} ${f(wy + 6)}q10 -4 20 0M${f(cx - 32)} ${f(wy + 26)}q16 -5 32 0M${f(cx - 4)} ${f(wy + 34)}q12 -4 24 0`,
        dur: 0.65
      }
    ],
    decor
  };
};
