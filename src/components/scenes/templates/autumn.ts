import type { SceneBuilder, SceneDecor, SceneShape } from '../../../lib/sceneSpec';
import { chance, circlePath, grassTuft, range, sparklePath, starPath } from '../../../lib/sceneKit';
import { int, pick, sample } from '../../../lib/random';

const GROUND = 428;

const MAPLE = 'M0 -7L2.4 -2L7 -3L4.2 2L6.4 7L0 4.4L-6.4 7L-4.2 2L-7 -3L-2.4 -2Z';

function mapleLeafShapes(vein = true): SceneShape[] {
  const shapes: SceneShape[] = [{ tag: 'path', d: MAPLE, className: 'gold maple-shape' }];
  if (vein) {
    shapes.push({ tag: 'path', d: 'M0 -4V5M0 -1L-4 2M0 -1L4 2', className: 'gold vein' });
  }
  return shapes;
}

function fanLeafShapes(): SceneShape[] {
  return [
    {
      tag: 'path',
      d: 'M0 0L-6 -6Q-20 -18 -18 -28Q-10 -30 -4 -24Q-2 -22 0 -18Q2 -22 4 -24Q10 -30 18 -28Q20 -18 6 -6Z',
      className: 'gold ginkgo-shape'
    },
    { tag: 'path', d: 'M0 0V-20M0 -10L-10 -24M0 -10L10 -24', className: 'gold vein' }
  ];
}

function leafDecor(
  rng: () => number,
  x: number,
  y: number,
  scale: number,
  at: number,
  kind: 'maple' | 'ginkgo' = 'maple'
): SceneDecor {
  return {
    at,
    mode: 'pop',
    sway: 'leaf',
    transform: `translate(${x} ${y}) rotate(${range(rng, -35, 35)}) scale(${scale})`,
    shapes: kind === 'maple' ? mapleLeafShapes() : fanLeafShapes()
  };
}

function fallingLeaf(rng: () => number, x: number, y: number, at: number): SceneDecor {
  return {
    at,
    mode: 'fade',
    sway: 'leaf',
    transform: `translate(${x} ${y}) rotate(${range(rng, -40, 40)}) scale(${range(rng, 0.45, 0.65, 2)})`,
    shapes: mapleLeafShapes()
  };
}

/* ---------------------------------------------------------- 枫树 */

const CANOPY =
  'M150 92C186 94 212 118 218 152C224 186 210 218 186 236C204 252 196 278 172 288C154 296 132 292 120 280C98 276 84 254 88 228C68 210 64 178 78 152C90 122 118 94 150 92Z';

const MAPLE_BRANCHES: ReadonlyArray<{ d: string; dur: number }> = [
  { d: 'M150 428C150 400 150 380 150 352', dur: 1.1 },
  { d: 'M150 398C140 384 128 374 116 368', dur: 0.6 },
  { d: 'M150 388C160 374 172 364 184 358', dur: 0.6 },
  { d: 'M150 352C146 330 138 314 126 300', dur: 0.55 },
  { d: 'M150 352C156 330 164 312 176 298', dur: 0.55 }
];

const MAPLE_SLOTS: ReadonlyArray<readonly [number, number, number]> = [
  [110, 142, 0.9],
  [150, 110, 1],
  [190, 142, 0.86],
  [100, 202, 0.78],
  [200, 202, 0.82],
  [150, 242, 0.7],
  [122, 300, 0.62],
  [178, 300, 0.66],
  [84, 176, 0.55],
  [216, 176, 0.58],
  [150, 292, 0.48],
  [64, 232, 0.5]
];

export const autumnMaple: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const leafCount = int(rng, 8, 11);
  const leaves = sample(rng, MAPLE_SLOTS, leafCount).sort((a, b) => a[1] - b[1]);
  const usePumpkin = chance(rng, 0.55);
  const fallingCount = int(rng, 3, 5);
  const grassCount = int(rng, 3, 5);
  const hasBird = chance(rng, 0.5);

  const fallingSlots: ReadonlyArray<readonly [number, number]> = [
    [58, 336],
    [240, 316],
    [74, 388],
    [226, 372],
    [262, 268]
  ];
  const grassSlots: ReadonlyArray<readonly [number, number, number]> = [
    [44, 20, -4],
    [64, 16, -2],
    [212, 18, 4],
    [238, 20, 2],
    [256, 14, 4]
  ];

  const decor: SceneDecor[] = [
    ...leaves.map(([x, y, scale], index) => leafDecor(rng, x, y, scale, 2.95 + index * 0.08)),
    ...sample(rng, fallingSlots, fallingCount).map(([x, y], index) =>
      fallingLeaf(rng, x, y, 3.45 + index * 0.08)
    ),
    ...sample(rng, grassSlots, grassCount).map(([x, h, lean], index) => ({
      at: 3.3 + index * 0.05,
      mode: 'fade' as const,
      sway: 'grass' as const,
      shapes: [{ tag: 'path' as const, d: grassTuft(x, h, lean), className: 'grass-line' }]
    }))
  ];

  if (usePumpkin) {
    decor.push({
      at: 3.4,
      mode: 'pop',
      shapes: [
        { tag: 'path', d: 'M208 414q0 -15 20 -15q20 0 20 15q0 15 -20 15q-20 0 -20 -15Z', className: 'paper-fill' },
        { tag: 'path', d: 'M228 399V429M218 400q-5 14 0 28M238 400q5 14 0 28' }
      ]
    });
  } else {
    decor.push({
      at: 3.4,
      mode: 'pop',
      shapes: [
        { tag: 'path', d: 'M58 428V404H108V428', className: 'paper-fill' },
        { tag: 'path', d: 'M58 406q25 -20 50 0' },
        { tag: 'path', d: 'M58 414H108' }
      ]
    });
  }

  if (hasBird) {
    decor.push({
      at: 3.55,
      mode: 'pop',
      sway: 'twinkle',
      transform: 'translate(226 104)',
      shapes: [{ tag: 'path', d: 'M0 0Q6 -7 12 -1Q18 -7 24 0', className: 'gold' }]
    });
  }

  return {
    label: '秋日枫树下落满枫叶',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 84, ry: 4.5 },
    fills: [{ d: CANOPY, className: 'canopy-fill' }],
    lines: [
      { d: CANOPY, dur: 1.5 },
      ...MAPLE_BRANCHES,
      { d: 'M28 428Q52 422 76 426', dur: 0.4 },
      { d: 'M224 428Q250 422 274 426', dur: 0.4 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 银杏枝 */

const GINKGO_BRANCHES: ReadonlyArray<{ d: string; dur: number }> = [
  { d: 'M74 428Q100 366 138 316Q180 260 230 208', dur: 1.4 },
  { d: 'M138 316Q112 288 84 272', dur: 0.7 },
  { d: 'M180 264Q198 234 228 222', dur: 0.65 },
  { d: 'M230 208Q246 190 268 184', dur: 0.45 },
  { d: 'M100 376Q78 360 60 358', dur: 0.55 },
  { d: 'M210 236Q218 208 214 184', dur: 0.5 }
];

const GINKGO_SLOTS: ReadonlyArray<readonly [number, number, number, number]> = [
  [232, 206, -12, 1.0],
  [268, 184, 18, 0.9],
  [214, 182, -28, 0.86],
  [228, 222, 24, 0.82],
  [84, 270, -32, 0.86],
  [62, 358, -18, 0.78],
  [180, 264, 12, 0.8],
  [138, 316, -8, 0.74],
  [190, 286, 30, 0.62],
  [112, 350, 20, 0.6],
  [150, 368, -16, 0.56]
];

export const autumnGinkgo: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const leafCount = int(rng, 8, 11);
  const leaves = sample(rng, GINKGO_SLOTS, leafCount).sort((a, b) => a[1] - b[1]);
  const fallenCount = int(rng, 4, 7);
  const grassCount = int(rng, 3, 5);
  const hasBird = chance(rng, 0.5);

  const fallenSlots: ReadonlyArray<readonly [number, number]> = [
    [52, 414],
    [80, 420],
    [108, 410],
    [190, 412],
    [220, 420],
    [248, 410],
    [138, 422]
  ];

  const decor: SceneDecor[] = [
    ...leaves.map(([x, y, rot, scale], index) => ({
      at: 2.95 + index * 0.08,
      mode: 'pop' as const,
      sway: 'leaf' as const,
      transform: `translate(${x} ${y}) rotate(${rot}) scale(${scale})`,
      shapes: fanLeafShapes()
    })),
    ...sample(rng, fallenSlots, fallenCount).map(([x, y], index) => ({
      at: 3.4 + index * 0.06,
      mode: 'fade' as const,
      sway: 'leaf' as const,
      transform: `translate(${x} ${y}) rotate(${range(rng, -50, 50)}) scale(${range(rng, 0.5, 0.7, 2)})`,
      shapes: fanLeafShapes()
    })),
    ...sample(
      rng,
      [
        [44, 20, -4],
        [64, 16, -2],
        [212, 18, 4],
        [238, 20, 2],
        [256, 14, 4]
      ] as const,
      grassCount
    ).map(([x, h, lean], index) => ({
      at: 3.3 + index * 0.05,
      mode: 'fade' as const,
      sway: 'grass' as const,
      shapes: [{ tag: 'path' as const, d: grassTuft(x, h, lean), className: 'grass-line' }]
    }))
  ];

  if (hasBird) {
    decor.push({
      at: 3.55,
      mode: 'pop',
      sway: 'twinkle',
      transform: 'translate(196 128)',
      shapes: [{ tag: 'path', d: 'M0 0Q6 -7 12 -1Q18 -7 24 0', className: 'gold' }]
    });
  }

  return {
    label: '垂下扇形银杏叶的秋日枝条',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 86, ry: 4.5 },
    lines: [
      ...GINKGO_BRANCHES,
      { d: 'M28 428Q52 422 76 426', dur: 0.4 },
      { d: 'M224 428Q250 422 274 426', dur: 0.4 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 南瓜丰收 */

function pumpkinOutline(cx: number, cy: number, w: number, h: number): string {
  const f = (n: number) => n.toFixed(1);
  return `M${f(cx - w / 2)} ${f(cy)}Q${f(cx - w / 2)} ${f(cy - h * 0.62)} ${f(cx)} ${f(
    cy - h * 0.62
  )}Q${f(cx + w / 2)} ${f(cy - h * 0.62)} ${f(cx + w / 2)} ${f(cy)}Q${f(cx + w / 2)} ${f(
    cy + h * 0.5
  )} ${f(cx)} ${f(cy + h * 0.5)}Q${f(cx - w / 2)} ${f(cy + h * 0.5)} ${f(cx - w / 2)} ${f(cy)}Z`;
}

function pumpkinRibs(cx: number, cy: number, w: number, h: number, count: number): string {
  const f = (n: number) => n.toFixed(1);
  const ribs: string[] = [];
  for (let i = 1; i <= count; i++) {
    const t = i / (count + 1);
    const x = cx - w / 2 + t * w;
    const bend = (t - 0.5) * w * 0.28;
    ribs.push(
      `M${f(cx + bend * 0.2)} ${f(cy - h * 0.58)}Q${f(x - bend * 0.4)} ${f(cy)} ${f(cx + bend * 0.2)} ${f(
        cy + h * 0.47
      )}`
    );
  }
  return ribs.join('');
}

export const autumnHarvest: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const smallCount = int(rng, 1, 2);
  const ribCount = pick(rng, [3, 4, 5] as const);
  const wheatCount = int(rng, 2, 4);
  const appleCount = int(rng, 2, 4);
  const leafCount = int(rng, 3, 5);
  const bigW = range(rng, 104, 122);
  const bigH = range(rng, 66, 78);
  const bigX = 150;
  const bigCy = 372;

  const lines = [
    { d: pumpkinOutline(bigX, bigCy, bigW, bigH), dur: 1.2 },
    { d: pumpkinRibs(bigX, bigCy, bigW, bigH, ribCount), dur: 0.9 },
    { d: `M${bigX} ${bigCy - bigH * 0.6}Q${bigX - 4} ${bigCy - bigH * 0.8} ${bigX + 6} ${bigCy - bigH * 0.92}`, dur: 0.5 },
    { d: `M${bigX + 2} ${bigCy - bigH * 0.78}Q${bigX + 22} ${bigCy - bigH * 0.95} ${bigX + 30} ${bigCy - bigH * 0.72}`, dur: 0.5 }
  ];

  const smallSlots: ReadonlyArray<readonly [number, number, number, number]> = [
    [78, 392, 58, 42],
    [224, 396, 52, 38],
    [110, 404, 36, 26]
  ];
  const smalls = sample(rng, smallSlots, smallCount);
  smalls.forEach(([cx, cy, w, h]) => {
    lines.push(
      { d: pumpkinOutline(cx, cy, w, h), dur: 0.8 },
      { d: pumpkinRibs(cx, cy, w, h, 3), dur: 0.6 },
      { d: `M${cx} ${cy - h * 0.6}V${cy - h * 0.78}`, dur: 0.35 }
    );
  });

  const wheatSlots: ReadonlyArray<readonly [number, number, number]> = [
    [40, 300, -4],
    [56, 330, -2],
    [258, 296, 4],
    [244, 326, 2]
  ];
  const wheat = sample(rng, wheatSlots, wheatCount);
  wheat.forEach(([x, top, lean]) => {
    lines.push({
      d: `M${x} 428Q${x + lean} 370 ${x + lean * 1.4} ${top}`,
      dur: 0.7
    });
  });

  const decor: SceneDecor[] = [];
  wheat.forEach(([x, top, lean], index) => {
    const tipX = x + lean * 1.4;
    decor.push({
      at: 3.15 + index * 0.07,
      mode: 'pop',
      sway: 'grass',
      transform: `translate(${tipX.toFixed(1)} ${top}) rotate(${lean * 2})`,
      shapes: [
        { tag: 'path', d: 'M0 0Q-7 -8 -4 -18Q4 -16 6 -6Q8 2 0 0Z', className: 'gold soft-fill' },
        { tag: 'path', d: 'M2 4Q10 -4 14 -12M0 8Q-8 2 -10 -6', className: 'gold' }
      ]
    });
  });

  const appleSlots: ReadonlyArray<readonly [number, number]> = [
    [42, 418],
    [258, 420],
    [126, 424],
    [176, 422],
    [214, 418]
  ];
  sample(rng, appleSlots, appleCount).forEach(([x, y], index) => {
    decor.push({
      at: 3.35 + index * 0.07,
      mode: 'pop',
      sway: 'twinkle',
      transform: `translate(${x} ${y})`,
      shapes: [
        { tag: 'circle', cx: 0, cy: 0, r: 7.5, className: 'gold soft-fill' },
        { tag: 'path', d: 'M0 -7Q2 -13 7 -14', className: 'gold' }
      ]
    });
  });

  sample(
    rng,
    [
      [58, 356, -28],
      [238, 352, 24],
      [104, 330, 16],
      [196, 334, -20],
      [32, 396, 10]
    ] as const,
    leafCount
  ).forEach(([x, y, rot], index) => {
    decor.push({
      at: 3.45 + index * 0.06,
      mode: 'fade',
      sway: 'leaf',
      transform: `translate(${x} ${y}) rotate(${rot}) scale(0.62)`,
      shapes: mapleLeafShapes()
    });
  });

  return {
    label: '堆满南瓜、麦穗与苹果的秋日丰收小景',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 108, ry: 5 },
    fills: [
      { d: pumpkinOutline(bigX, bigCy, bigW, bigH), className: 'canopy-fill' },
      ...smalls.map(([cx, cy, w, h]) => ({ d: pumpkinOutline(cx, cy, w, h), className: 'canopy-fill' }))
    ],
    lines,
    decor
  };
};

/* ---------------------------------------------------------- 柿子枝 */

const PERSIMMON_BRANCH = 'M26 76Q92 48 152 82Q214 114 274 80';
const PERSIMMON_SLOTS: ReadonlyArray<readonly [number, number, number]> = [
  [72, 214, 0.95],
  [120, 262, 1.05],
  [172, 226, 0.92],
  [220, 284, 1.0],
  [94, 320, 0.82],
  [194, 338, 0.86]
];

export const autumnPersimmon: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const fruitCount = int(rng, 4, 6);
  const fruits = sample(rng, PERSIMMON_SLOTS, fruitCount).sort((a, b) => a[1] - b[1]);
  const leafCount = int(rng, 5, 8);
  const hasCrate = chance(rng, 0.65);
  const fallingCount = int(rng, 2, 4);

  const twigs: string[] = [];
  const leafSlots: ReadonlyArray<readonly [number, number, number]> = [
    [48, 94, -24],
    [104, 112, 16],
    [150, 74, -12],
    [196, 100, 26],
    [240, 96, -20],
    [270, 70, 12],
    [132, 142, -8]
  ];
  const leafLines: Array<{ d: string; dur: number }> = [];

  fruits.forEach(([x, y]) => {
    const attachX = 50 + ((x - 50) / 200) * 210;
    twigs.push(`M${attachX.toFixed(1)} 78Q${(attachX + (x - attachX) * 0.4).toFixed(1)} ${(y * 0.55).toFixed(1)} ${x} ${y - 14}`);
  });

  sample(rng, leafSlots, leafCount).forEach(([x, y, rot]) => {
    leafLines.push({ d: `M${x} ${y}q${rot > 0 ? 12 : -12} -6 ${rot > 0 ? 24 : -24} 4q-10 8 ${rot > 0 ? -24 : 24} -4`, dur: 0.45 });
  });

  const decor: SceneDecor[] = [];

  fruits.forEach(([x, y, scale], index) => {
    decor.push({
      at: 3.05 + index * 0.1,
      mode: 'pop',
      sway: 'blossom',
      transform: `translate(${x} ${y}) scale(${scale})`,
      shapes: [
        { tag: 'path', d: 'M0 -15C10 -15 17 -7 17 2C17 10 9 16 0 16C-9 16 -17 10 -17 2C-17 -7 -10 -15 0 -15Z', className: 'gold soft-fill' },
        { tag: 'path', d: starPath(0, -13, 8, 3, 4, -Math.PI / 2), className: 'gold' },
        { tag: 'path', d: 'M0 -15V-22', className: 'gold' },
        { tag: 'path', d: 'M-6 -6Q0 2 6 -6', className: 'gold' }
      ]
    });
  });

  sample(
    rng,
    [
      [54, 358],
      [250, 334],
      [78, 392],
      [226, 380]
    ] as const,
    fallingCount
  ).forEach(([x, y], index) => {
    decor.push({
      at: 3.5 + index * 0.08,
      mode: 'fade',
      sway: 'leaf',
      transform: `translate(${x} ${y}) rotate(${range(rng, -30, 30)}) scale(0.58)`,
      shapes: mapleLeafShapes()
    });
  });

  decor.push({
    at: 3.3,
    mode: 'fade',
    sway: 'grass',
    shapes: [
      { tag: 'path', d: grassTuft(44, 20, -3), className: 'grass-line' },
      { tag: 'path', d: grassTuft(254, 18, 3), className: 'grass-line' }
    ]
  });

  if (hasCrate) {
    decor.push({
      at: 3.35,
      mode: 'pop',
      shapes: [
        { tag: 'path', d: 'M108 396H192V426H108Z', className: 'paper-fill' },
        { tag: 'path', d: 'M108 408H192M126 396V426M150 396V426M174 396V426' },
        { tag: 'circle', cx: 126, cy: 390, r: 10, className: 'gold soft-fill' },
        { tag: 'circle', cx: 158, cy: 388, r: 11, className: 'gold soft-fill' },
        { tag: 'circle', cx: 184, cy: 392, r: 9, className: 'gold soft-fill' }
      ]
    });
  }

  return {
    label: '挂满柿子的秋日枝头与木箱',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 100, ry: 4.5 },
    lines: [
      { d: PERSIMMON_BRANCH, dur: 1.2 },
      ...twigs.map((d) => ({ d, dur: 0.6 })),
      ...leafLines,
      { d: 'M24 428Q52 422 80 426', dur: 0.4 },
      { d: 'M220 428Q250 422 278 426', dur: 0.4 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 芦苇与归雁 */

export const autumnReeds: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const reedCount = int(rng, 5, 7);
  const gooseCount = pick(rng, [5, 6, 7] as const);
  const sunLeft = chance(rng, 0.5);
  const hasSun = chance(rng, 0.75);
  const leafCount = int(rng, 2, 4);

  const stalkPaths: string[] = [];
  const leafPaths: string[] = [];
  const decor: SceneDecor[] = [];
  const reedSlots: ReadonlyArray<readonly [number, number, number]> = [
    [42, 176, -14],
    [64, 208, -6],
    [88, 154, 10],
    [112, 196, 16],
    [196, 186, -16],
    [222, 162, -8],
    [248, 204, 6],
    [270, 150, 14]
  ];
  const reeds = sample(rng, reedSlots, reedCount);

  reeds.forEach(([x, height, lean], index) => {
    const topX = x + lean;
    const topY = GROUND - height;
    stalkPaths.push(`M${x} ${GROUND}Q${(x + lean * 0.3).toFixed(1)} ${(GROUND - height * 0.5).toFixed(1)} ${topX} ${topY}`);
    leafPaths.push(
      `M${(x + lean * 0.25).toFixed(1)} ${(GROUND - height * 0.36).toFixed(1)}q${lean > 0 ? 20 : -20} -14 ${lean > 0 ? 34 : -34} -4q-16 12 ${lean > 0 ? -34 : 34} 4`,
      `M${(x + lean * 0.5).toFixed(1)} ${(GROUND - height * 0.62).toFixed(1)}q${lean > 0 ? 14 : -14} -10 ${lean > 0 ? 24 : -24} -4q-12 10 ${lean > 0 ? -24 : 24} 4`
    );
    decor.push({
      at: 3.05 + index * 0.08,
      mode: 'pop',
      sway: 'grass',
      transform: `translate(${topX} ${topY}) rotate(${lean * 0.5})`,
      shapes:
        index % 2 === 0
          ? [
              { tag: 'ellipse', cx: 0, cy: 12, rx: 5, ry: 18, className: 'gold soft-fill' },
              { tag: 'path', d: 'M0 30V42', className: 'gold' }
            ]
          : [
              { tag: 'path', d: 'M0 8Q-10 -8 -4 -24Q2 -10 0 8Q8 -6 12 -18Q12 0 0 8Z', className: 'gold soft-fill' }
            ]
    });
  });

  const gooseFormation: Array<[number, number]> = [];
  const originX = sunLeft ? 214 : 56;
  const dir = sunLeft ? -1 : 1;
  for (let i = 0; i < gooseCount; i++) {
    const row = Math.ceil(i / 2);
    const side = i % 2 === 0 ? 0 : i % 4 === 1 ? -1 : 1;
    gooseFormation.push([originX + dir * row * 22 + (sunLeft ? 1 : -1) * 0, 96 + row * 16 + side * row * 10]);
  }

  decor.push(
    ...gooseFormation.map(([x, y], index) => ({
      at: 3.15 + index * 0.07,
      mode: 'pop' as const,
      sway: 'gull' as const,
      transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${range(rng, 0.55, 0.75, 2)})`,
      shapes: [{ tag: 'path' as const, d: 'M0 0Q7 -7 14 0Q21 -7 28 0', className: 'gold' }]
    }))
  );

  if (hasSun) {
    const sx = sunLeft ? 66 : 234;
    decor.push({
      at: 2.2,
      mode: 'sun',
      transform: `translate(${sx} 148)`,
      shapes: [
        { tag: 'circle', cx: 0, cy: 0, r: 24, className: 'gold soft-fill' },
        ...Array.from({ length: 10 }, (_, i) => {
          const angle = (i / 10) * Math.PI * 2;
          return {
            tag: 'line' as const,
            x1: Math.cos(angle) * 30,
            y1: Math.sin(angle) * 30,
            x2: Math.cos(angle) * 38,
            y2: Math.sin(angle) * 38,
            className: 'gold'
          };
        })
      ]
    });
  }

  sample(
    rng,
    [
      [82, 402],
      [124, 414],
      [178, 404],
      [212, 416]
    ] as const,
    leafCount
  ).forEach(([x, y], index) => {
    decor.push({
      at: 3.45 + index * 0.06,
      mode: 'fade',
      sway: 'twinkle',
      transform: `translate(${x} ${y}) rotate(${range(rng, -20, 20)})`,
      shapes: [{ tag: 'path', d: 'M0 0Q10 -5 18 0Q8 5 0 0Z', className: 'gold soft-fill' }]
    });
  });

  return {
    label: '水边摇曳的芦苇与南飞的雁群',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 108, ry: 4.5 },
    fills: [{ d: 'M18 404Q150 386 282 404L282 428L18 428Z', className: 'scene-fill' }],
    lines: [
      { d: 'M14 394Q82 360 150 386Q218 410 286 376', dur: 1.1 },
      { d: 'M18 404Q150 386 282 404', dur: 0.9 },
      { d: stalkPaths.join(''), dur: 1.5 },
      { d: leafPaths.join(''), dur: 1.2 },
      { d: 'M46 418q16 -5 32 0M186 420q18 -6 36 0M116 424q10 -4 20 0', dur: 0.5 },
      { d: grassTuft(30, 18, -2), dur: 0.35 },
      { d: grassTuft(270, 16, 2), dur: 0.35 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 秋千 */

export const autumnSwing: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const seatY = range(rng, 348, 368);
  const leafCount = int(rng, 8, 11);
  const fallingCount = int(rng, 3, 5);
  const hasBasket = chance(rng, 0.6);
  const hasBird = chance(rng, 0.55);

  const canopy = 'M120 100C150 72 206 72 236 104C258 130 248 164 218 172C190 180 150 172 128 150C110 132 108 114 120 100Z';
  const leafSlots: ReadonlyArray<readonly [number, number, number]> = [
    [142, 104, 0.8],
    [176, 88, 0.9],
    [210, 108, 0.8],
    [130, 138, 0.72],
    [166, 132, 0.86],
    [204, 142, 0.76],
    [236, 130, 0.62],
    [184, 158, 0.66],
    [152, 164, 0.58]
  ];

  const decor: SceneDecor[] = [
    ...sample(rng, leafSlots, leafCount).map(([x, y, scale], index) =>
      leafDecor(rng, x, y, scale, 3.05 + index * 0.07)
    ),
    ...sample(
      rng,
      [
        [54, 330],
        [250, 312],
        [72, 382],
        [236, 384],
        [268, 260]
      ] as const,
      fallingCount
    ).map(([x, y], index) => fallingLeaf(rng, x, y, 3.45 + index * 0.08)),
    {
      at: 3.35,
      mode: 'fade',
      sway: 'grass',
      shapes: [
        { tag: 'path', d: grassTuft(30, 20, -3), className: 'grass-line' },
        { tag: 'path', d: grassTuft(270, 18, 3), className: 'grass-line' }
      ]
    }
  ];

  if (hasBasket) {
    decor.push({
      at: 3.3,
      mode: 'pop',
      shapes: [
        { tag: 'path', d: 'M184 340H220V360H184Z', className: 'paper-fill' },
        { tag: 'path', d: 'M184 340Q202 322 220 340' },
        { tag: 'path', d: 'M184 348H220' }
      ]
    });
  }

  if (hasBird) {
    decor.push({
      at: 3.55,
      mode: 'pop',
      sway: 'twinkle',
      transform: 'translate(160 316)',
      shapes: [
        { tag: 'path', d: 'M0 0Q6 -8 12 -2Q18 -8 24 0', className: 'gold' },
        { tag: 'circle', cx: 4, cy: -2, r: 1.4, className: 'ink-dot' }
      ]
    });
  }

  return {
    label: '秋日树下轻轻摆动的秋千',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 106, ry: 5 },
    fills: [{ d: canopy, className: 'canopy-fill' }],
    lines: [
      { d: canopy, dur: 1.4 },
      { d: 'M62 428Q70 360 72 304Q74 242 82 188', dur: 1.3 },
      { d: 'M98 428Q92 360 90 306Q90 248 88 200', dur: 1.2 },
      { d: 'M84 224Q132 194 198 180Q228 174 252 160', dur: 0.9 },
      { d: 'M190 182Q208 166 224 160', dur: 0.5 },
      { d: 'M74 300Q52 288 42 270', dur: 0.45 },
      { d: `M172 182V${seatY.toFixed(1)}M222 176V${seatY.toFixed(1)}`, dur: 0.7 },
      { d: `M162 ${seatY.toFixed(1)}H232V${(seatY + 10).toFixed(1)}H162Z`, dur: 0.7 },
      { d: `M170 ${(seatY + 10).toFixed(1)}V${(seatY + 22).toFixed(1)}M224 ${(seatY + 10).toFixed(1)}V${(seatY + 22).toFixed(1)}`, dur: 0.4 },
      { d: 'M28 428Q52 422 76 426', dur: 0.4 },
      { d: 'M224 428Q250 422 274 426', dur: 0.4 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 桂花与明月 */

/** 一小簇桂花：四瓣细圆 + 金色花心，作为装饰组可整体缩放 */
function osmanthusShapes(): SceneShape[] {
  const shapes: SceneShape[] = [];
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.4;
    shapes.push({
      tag: 'circle',
      cx: Math.cos(angle) * 4.4,
      cy: Math.sin(angle) * 4.4,
      r: 2.6,
      className: 'gold gold-fill'
    });
  }
  shapes.push({ tag: 'circle', cx: 0, cy: 0, r: 1.8, className: 'gold-dot' });
  return shapes;
}

export const autumnMoon: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const leafCount = int(rng, 6, 8);
  const blossomCount = int(rng, 6, 8);
  const starCount = int(rng, 4, 6);
  const cloudCount = int(rng, 1, 2);
  const petalCount = int(rng, 3, 4);

  const leafSlots: ReadonlyArray<readonly [number, number, number, number]> = [
    [30, 96, -24, 0.95],
    [52, 78, 20, 0.88],
    [78, 78, -18, 0.92],
    [94, 86, 26, 0.86],
    [118, 90, -22, 0.9],
    [142, 88, 18, 0.84],
    [158, 76, -10, 0.8],
    [66, 58, 12, 0.76],
    [132, 68, -30, 0.72]
  ];

  const blossomSlots: ReadonlyArray<readonly [number, number, number]> = [
    [46, 64, 0.9],
    [70, 54, 0.82],
    [92, 70, 0.86],
    [110, 94, 0.92],
    [132, 102, 0.84],
    [152, 64, 0.76],
    [124, 74, 0.68],
    [84, 90, 0.7],
    [160, 90, 0.62]
  ];

  const decor: SceneDecor[] = [
    {
      at: 2.2,
      mode: 'fade',
      sway: 'twinkle',
      shapes: [
        { tag: 'circle', cx: 220, cy: 106, r: 58, className: 'moon-glow' },
        { tag: 'circle', cx: 220, cy: 106, r: 42, className: 'gold moon-fill' },
        { tag: 'circle', cx: 204, cy: 94, r: 6, className: 'gold' },
        { tag: 'circle', cx: 234, cy: 122, r: 4.5, className: 'gold' },
        { tag: 'circle', cx: 232, cy: 90, r: 3, className: 'gold' }
      ]
    },
    ...sample(rng, leafSlots, leafCount).map(([x, y, rot, scale], index) => ({
      at: 2.9 + index * 0.06,
      mode: 'pop' as const,
      sway: 'leaf' as const,
      transform: `translate(${x} ${y}) rotate(${rot}) scale(${scale})`,
      shapes: [
        { tag: 'path' as const, d: 'M0 0Q8 -9 24 -3Q11 4 0 0Z', className: 'canopy-fill' },
        { tag: 'path' as const, d: 'M3 -1Q12 -2 21 -3', className: 'vein' }
      ]
    })),
    ...sample(rng, blossomSlots, blossomCount).map(([x, y, scale], index) => ({
      at: 3.05 + index * 0.05,
      mode: 'pop' as const,
      sway: 'blossom' as const,
      transform: `translate(${x} ${y}) rotate(${range(rng, -20, 20, 1)}) scale(${scale})`,
      shapes: osmanthusShapes()
    })),
    ...sample(
      rng,
      [
        [148, 162, 0.8],
        [52, 172, 0.55],
        [170, 196, 0.62]
      ] as const,
      cloudCount
    ).map(([x, y, s], index) => ({
      at: 2.4 + index * 0.14,
      mode: 'fade' as const,
      sway: 'cloud' as const,
      shapes: [
        {
          tag: 'path' as const,
          d: `M${x} ${y}q${8 * s} ${-13 * s} ${24 * s} ${-12 * s}q${8 * s} ${-10 * s} ${20 * s} ${-8 * s}q${14 * s} 1 ${18 * s} ${12 * s}`,
          className: 'cloud-line'
        }
      ]
    })),
    ...sample(
      rng,
      [
        [26, 46],
        [108, 36],
        [160, 46],
        [64, 136],
        [182, 150],
        [256, 166],
        [122, 118]
      ] as const,
      starCount
    ).map(([x, y], index) => ({
      at: 2.45 + index * 0.06,
      mode: 'pop' as const,
      sway: 'twinkle' as const,
      transform: `translate(${x} ${y})`,
      shapes: [{ tag: 'path' as const, d: sparklePath(0, 0, range(rng, 3.2, 5.2)), className: 'gold' }]
    })),
    ...sample(
      rng,
      [
        [68, 132],
        [108, 152],
        [86, 172],
        [148, 134],
        [42, 178]
      ] as const,
      petalCount
    ).map(([x, y], index) => ({
      at: 3.35 + index * 0.09,
      mode: 'fade' as const,
      sway: 'float' as const,
      transform: `translate(${x} ${y})`,
      shapes: [{ tag: 'circle' as const, cx: 0, cy: 0, r: 2, className: 'gold-dot' }]
    })),
    ...[0, 1].map((index) => ({
      at: 3.5 + index * 0.2,
      mode: 'fade' as const,
      sway: 'cloud' as const,
      transform: `translate(${112 + (index === 0 ? -2 : 3)} ${366 - index * 15})`,
      shapes: [{ tag: 'path' as const, d: 'M0 0q-7 -7 0 -12q7 -6 0 -11', className: 'smoke' }]
    }))
  ];

  return {
    label: '桂花枝下的明月与茶点',
    flip,
    shadow: { cx: 150, cy: 426, rx: 96, ry: 5 },
    fills: [
      { d: 'M94 382Q94 400 112 400Q130 400 130 382Z', className: 'paper-fill' },
      { d: 'M148 390H166L163 400H151Z', className: 'paper-fill' },
      { d: 'M172 388H188L185 400H175Z', className: 'paper-fill' },
      { d: 'M202 400V388Q202 378 214 378Q226 378 226 388V400Z', className: 'canopy-fill' }
    ],
    lines: [
      { d: 'M8 94Q48 72 96 82Q132 90 158 76', dur: 1.2 },
      { d: 'M42 82Q58 60 82 50M104 83Q124 96 146 100M136 82Q150 66 166 60', dur: 0.7 },
      { d: 'M16 428H284', dur: 0.6 },
      { d: 'M64 400H236M78 400V426M222 400V426', dur: 0.7 },
      { d: 'M94 382Q94 400 112 400Q130 400 130 382Z', dur: 0.8 },
      { d: 'M95 388Q82 386 80 372Q88 380 96 380', dur: 0.5 },
      { d: 'M130 384Q144 384 142 395Q139 402 130 396', dur: 0.5 },
      { d: `M102 382Q112 372 122 382${circlePath(112, 369, 3)}`, dur: 0.45 },
      {
        d: 'M148 390H166L163 400H151ZM148 394H164M172 388H188L185 400H175ZM173 391H187',
        dur: 0.6
      },
      {
        d: 'M194 400H234M202 400V388Q202 378 214 378Q226 378 226 388V400M208 386H220M210 392H218',
        dur: 0.7
      }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 单车与秋叶 */

export const autumnBicycle: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const basketLeafCount = int(rng, 3, 4);
  const fallingCount = int(rng, 2, 4);
  const grassCount = int(rng, 3, 4);
  const hasBird = chance(rng, 0.6);
  const hasBell = chance(rng, 0.65);
  const basketKind = pick(rng, ['maple', 'ginkgo', 'mixed'] as const);

  const spokes = (x: number, y: number, at: number): SceneDecor => ({
    at,
    mode: 'fade',
    transform: `translate(${x} ${y})`,
    shapes: [
      ...Array.from({ length: 8 }, (_, index) => {
        const angle = (index / 8) * Math.PI * 2;
        return {
          tag: 'line' as const,
          x1: Number((Math.cos(angle) * 6).toFixed(1)),
          y1: Number((Math.sin(angle) * 6).toFixed(1)),
          x2: Number((Math.cos(angle) * 37).toFixed(1)),
          y2: Number((Math.sin(angle) * 37).toFixed(1)),
          className: 'vein'
        };
      }),
      { tag: 'circle', cx: 0, cy: 0, r: 3.2, className: 'gold soft-fill' }
    ]
  });

  const basketLeaves = sample(
    rng,
    [
      [200, 328, 0.78, 0],
      [212, 322, 0.86, 1],
      [221, 330, 0.72, 2],
      [194, 336, 0.64, 0]
    ] as const,
    basketLeafCount
  ).map(([x, y, scale, slot], index) => {
    const kind =
      basketKind === 'mixed'
        ? slot === 1
          ? 'ginkgo'
          : 'maple'
        : basketKind;
    return leafDecor(rng, x, y, scale, 3.2 + index * 0.1, kind);
  });

  const decor: SceneDecor[] = [
    spokes(88, 384, 2.95),
    spokes(212, 384, 3.05),
    ...basketLeaves,
    ...sample(
      rng,
      [
        [46, 280],
        [256, 246],
        [234, 324],
        [130, 246],
        [68, 194]
      ] as const,
      fallingCount
    ).map(([x, y], index) => fallingLeaf(rng, x, y, 3.45 + index * 0.08)),
    ...sample(
      rng,
      [
        [22, 18, -3],
        [38, 13, -2],
        [262, 18, 3],
        [278, 13, 2]
      ] as const,
      grassCount
    ).map(([x, h, lean], index) => ({
      at: 3.3 + index * 0.05,
      mode: 'fade' as const,
      sway: 'grass' as const,
      shapes: [{ tag: 'path' as const, d: grassTuft(x, h, lean), className: 'grass-line' }]
    }))
  ];

  if (hasBird) {
    decor.push({
      at: 3.65,
      mode: 'pop',
      sway: 'twinkle',
      transform: 'translate(174 290)',
      shapes: [
        { tag: 'path', d: 'M0 0Q6 -8 12 -2Q18 -8 24 0', className: 'gold' },
        { tag: 'circle', cx: 4, cy: -2, r: 1.4, className: 'ink-dot' }
      ]
    });
  }

  if (hasBell) {
    decor.push({
      at: 3.55,
      mode: 'pop',
      sway: 'twinkle',
      transform: 'translate(198 300)',
      shapes: [
        { tag: 'circle', cx: 0, cy: 0, r: 4.2, className: 'gold soft-fill' },
        { tag: 'circle', cx: 0, cy: 1.5, r: 1.2, className: 'ink-dot' }
      ]
    });
  }

  return {
    label: '车篮里装着秋叶的自行车',
    flip,
    shadow: { cx: 150, cy: 426, rx: 118, ry: 5 },
    fills: [
      { d: 'M100 304Q116 296 134 302Q118 311 100 304Z', className: 'paper-fill' },
      { d: 'M190 322H226L222 354H194Z', className: 'paper-fill' }
    ],
    lines: [
      { d: circlePath(88, 384, 40), dur: 1.2 },
      { d: circlePath(212, 384, 40), dur: 1.2 },
      {
        d: 'M116 322L186 318L142 384L116 322M142 384L88 384M118 324L88 384M186 318L190 334L212 384',
        dur: 1.2
      },
      { d: 'M186 318L184 300M170 296Q184 288 200 296', dur: 0.6 },
      { d: 'M116 322V304', dur: 0.4 },
      { d: 'M100 304Q116 296 134 302Q118 311 100 304Z', dur: 0.6 },
      {
        d: `M142 384L154 394M142 384L130 374M148 394H160M124 374H136${circlePath(142, 384, 8)}`,
        dur: 0.6
      },
      { d: 'M46 369A45 45 0 0 1 130 369M170 369A45 45 0 0 1 254 369', dur: 0.8 },
      {
        d: 'M190 322H226L222 354H194ZM196 332H224M197 340H223M199 348H221M204 322L206 354M212 322L213 354M219 322L220 354',
        dur: 0.9
      },
      { d: 'M14 428H286M24 428Q36 418 48 426M252 426Q264 416 276 424', dur: 0.7 }
    ],
    decor
  };
};
