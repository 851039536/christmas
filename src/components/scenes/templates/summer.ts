import type { SceneBuilder, SceneDecor, SceneShape } from '../../../lib/sceneSpec';
import {
  chance,
  ellipsePath,
  grassTuft,
  range,
  sparklePath,
  starPath
} from '../../../lib/sceneKit';
import { int, pick, sample } from '../../../lib/random';

const GROUND = 428;

function rotate(x: number, y: number, degrees: number): [number, number] {
  const rad = (degrees * Math.PI) / 180;
  return [x * Math.cos(rad) - y * Math.sin(rad), x * Math.sin(rad) + y * Math.cos(rad)];
}

function petalPath(
  angleDeg: number,
  baseR: number,
  tipR: number,
  halfW: number
): string {
  const span = tipR - baseR;
  const points: Array<[number, number]> = [
    [0, -baseR],
    [-halfW, -(baseR + span * 0.25)],
    [-halfW, -(baseR + span * 0.75)],
    [0, -tipR],
    [halfW, -(baseR + span * 0.75)],
    [halfW, -(baseR + span * 0.25)],
    [0, -baseR]
  ].map(([x, y]) => rotate(x, y, angleDeg));
  const f = (n: number) => n.toFixed(1);
  return `M${f(points[0][0])} ${f(points[0][1])}C${f(points[1][0])} ${f(points[1][1])} ${f(
    points[2][0]
  )} ${f(points[2][1])} ${f(points[3][0])} ${f(points[3][1])}C${f(points[4][0])} ${f(
    points[4][1]
  )} ${f(points[5][0])} ${f(points[5][1])} ${f(points[6][0])} ${f(points[6][1])}Z`;
}

function cloudPath(x: number, y: number, s: number): string {
  return `M${x} ${y}q${8 * s} ${-15 * s} ${26 * s} ${-14 * s}q${7 * s} ${-11 * s} ${21 * s} ${-10 * s}q${16 * s} 0 ${21 * s} ${13 * s}q${15 * s} 2 ${15 * s} ${11 * s}`;
}

function gull(x: number, y: number, scale = 1): SceneShape {
  const s = scale;
  return { tag: 'path', d: `M${x} ${y}q${8 * s} ${-9 * s} ${16 * s} 0q${8 * s} ${-9 * s} ${16 * s} 0`, className: 'gold' };
}

/* ---------------------------------------------------------- 夏日帆船 */

export const summerSail: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const sunLeft = chance(rng, 0.5);
  const sun = { x: sunLeft ? range(rng, 58, 82) : range(rng, 218, 242), y: range(rng, 82, 106) };
  const boatX = range(rng, 132, 168);
  const rayCount = pick(rng, [12, 14, 16] as const);
  const cloudCount = int(rng, 1, 3);
  const gullCount = int(rng, 1, 3);
  const reedCount = int(rng, 3, 5);
  const sailStyle = pick(rng, ['double', 'single'] as const);

  const rays = Array.from({ length: rayCount }, (_, index) => {
    const angle = (index / rayCount) * Math.PI * 2;
    return {
      tag: 'line' as const,
      x1: Math.cos(angle) * 24,
      y1: Math.sin(angle) * 24,
      x2: Math.cos(angle) * 34,
      y2: Math.sin(angle) * 34,
      className: 'gold'
    };
  });

  const waves = [
    { d: 'M0 382Q15 374 30 382T60 382T90 382T120 382T150 382T180 382T210 382T240 382T270 382T300 382', dur: 1.4 },
    { d: 'M0 404Q18 396 36 404T72 404T108 404T144 404T180 404T216 404T252 404T288 404T300 404', dur: 1.2 },
    { d: 'M0 424Q12 418 24 424T48 424T72 424T96 424T120 424T144 424T168 424T192 424T216 424T240 424T264 424T288 424T300 424', dur: 1.0 }
  ];

  const sailShapes: SceneShape[] = [
    { tag: 'path', d: 'M118 372L182 372L170 394L130 394Z', className: 'paper-fill', dur: 0.7 },
    { tag: 'path', d: 'M150 372V300', className: 'mast', dur: 0.6 },
    { tag: 'path', d: 'M150 306L150 366L198 366Z', className: 'sail', dur: 0.8 },
    ...(sailStyle === 'double'
      ? [{ tag: 'path' as const, d: 'M150 312L150 366L112 366Z', className: 'sail', dur: 0.8 }]
      : []),
    { tag: 'path', d: 'M150 300L163 304L150 308', className: 'gold soft-fill', dur: 0.4 }
  ];

  const decor: SceneDecor[] = [
    {
      at: 2.05,
      mode: 'sun',
      transform: `translate(${sun.x.toFixed(1)} ${sun.y.toFixed(1)})`,
      shapes: [
        { tag: 'circle', cx: 0, cy: 0, r: 22, className: 'gold' },
        { tag: 'circle', cx: 0, cy: 0, r: 12, className: 'gold' },
        ...rays
      ]
    },
    ...sample(
      rng,
      [
        [42, 108, 1],
        [196, 64, 0.9],
        [44, 190, 0.7]
      ] as const,
      cloudCount
    ).map(([x, y, s], index) => ({
      at: 2.2 + index * 0.16,
      mode: 'fade' as const,
      sway: 'cloud' as const,
      shapes: [{ tag: 'path' as const, d: cloudPath(x, y, s), className: 'cloud-line' }]
    })),
    ...sample(
      rng,
      [
        [62, 160],
        [206, 138],
        [128, 196],
        [252, 210]
      ] as const,
      gullCount
    ).map(([x, y], index) => ({
      at: 2.7 + index * 0.12,
      mode: 'pop' as const,
      sway: 'gull' as const,
      transform: `translate(${x} ${y})`,
      shapes: [gull(0, 0)]
    })),
    {
      at: 2.95,
      mode: 'draw',
      transform: `translate(${(boatX - 150).toFixed(1)} 0)`,
      step: 0.13,
      shapes: sailShapes
    },
    ...sample(
      rng,
      [
        'M46 428q2 -26 10 -40',
        'M58 428q0 -20 8 -30',
        'M246 428q-2 -24 -10 -36',
        'M234 428q0 -18 -8 -28',
        'M70 428q1 -14 6 -22'
      ],
      reedCount
    ).map((d, index) => ({
      at: 3.1 + index * 0.06,
      mode: 'fade' as const,
      sway: 'grass' as const,
      shapes: [{ tag: 'path' as const, d, className: 'grass-line' }]
    }))
  ];

  return {
    label: '夏日海面上的帆船与太阳',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 92, ry: 4.5 },
    lines: [
      { d: 'M0 360H300', dur: 1.1 },
      ...waves,
      { d: 'M96 428q54 -8 108 0', dur: 0.8 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 向日葵 */

function sunflowerHead(cx: number, cy: number, scale: number, petalCount: number): SceneDecor {
  const petals: SceneShape[] = [];
  for (let i = 0; i < petalCount; i++) {
    const angle = (i / petalCount) * 360;
    petals.push({ tag: 'path', d: petalPath(angle, 28, 62, 8.5), className: 'gold' });
  }
  const dots: SceneShape[] = [
    { tag: 'circle', cx: 0, cy: 0, r: 24, className: 'gold gold-fill' },
    { tag: 'circle', cx: 0, cy: 0, r: 14, className: 'gold' }
  ];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    dots.push({
      tag: 'circle',
      cx: Math.cos(angle) * 9,
      cy: Math.sin(angle) * 9,
      r: 1.6,
      className: 'ink-dot'
    });
  }
  return {
    at: 3.0,
    mode: 'pop',
    sway: 'blossom',
    transform: `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${scale})`,
    shapes: [...petals, ...dots]
  };
}

export const summerSunflower: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const petalCount = pick(rng, [14, 16, 18] as const);
  const smallCount = int(rng, 1, 2);
  const hasBee = chance(rng, 0.65);
  const leafCount = int(rng, 2, 4);
  const bigX = range(rng, 142, 160);
  const bigY = range(rng, 212, 232);

  const smallSlots: ReadonlyArray<readonly [number, number, number]> = [
    [78, 292, 0.62],
    [224, 276, 0.68],
    [62, 236, 0.5]
  ];
  const smalls = sample(rng, smallSlots, smallCount);

  const stems = [`M${bigX.toFixed(1)} 428Q${(bigX - 10).toFixed(1)} 350 ${bigX.toFixed(1)} ${(bigY + 34).toFixed(1)}`];
  smalls.forEach(([x, y]) => {
    stems.push(`M${x} 428Q${(x - 6).toFixed(1)} 370 ${x} ${(y + 22).toFixed(1)}`);
  });

  const leafPaths: string[] = [
    `M${(bigX - 4).toFixed(1)} 356q-28 -18 -44 -4q22 18 44 4`,
    `M${(bigX + 4).toFixed(1)} 384q28 -16 42 -2q-20 16 -42 2`
  ].slice(0, leafCount);

  const decor: SceneDecor[] = [
    sunflowerHead(bigX, bigY, 1, petalCount),
    ...smalls.map(([x, y, s], index) => ({
      ...sunflowerHead(x, y, s, 12 + index * 2),
      at: 3.2 + index * 0.14
    })),
    {
      at: 3.4,
      mode: 'pop',
      sway: 'twinkle',
      transform: 'translate(230 186)',
      shapes: [
        { tag: 'path', d: 'M0 0C-10 -12 -18 -6 -4 2C-14 8 -6 14 0 4C6 14 14 8 4 2C18 -6 10 -12 0 0Z', className: 'gold' },
        { tag: 'path', d: 'M0 0V7' }
      ]
    }
  ];

  if (hasBee) {
    decor.push({
      at: 3.55,
      mode: 'pop',
      sway: 'twinkle',
      transform: `translate(${range(rng, 52, 88).toFixed(1)} ${range(rng, 176, 214).toFixed(1)})`,
      shapes: [
        { tag: 'ellipse', cx: 0, cy: 0, rx: 6, ry: 4, className: 'gold soft-fill' },
        { tag: 'path', d: 'M-2 -4L-5 -10M2 -4L5 -10M-2 4L-5 9M2 4L5 9', className: 'gold' }
      ]
    });
  }

  decor.push({
    at: 3.5,
    mode: 'fade',
    sway: 'grass',
    shapes: [
      { tag: 'path', d: grassTuft(42, 22, -3), className: 'grass-line' },
      { tag: 'path', d: grassTuft(248, 20, 3), className: 'grass-line' },
      { tag: 'path', d: grassTuft(208, 14, -2), className: 'grass-line' }
    ]
  });

  return {
    label: '阳光下盛开的向日葵',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 92, ry: 5 },
    lines: [
      ...stems.map((d) => ({ d, dur: 1.0 })),
      ...leafPaths.map((d) => ({ d, dur: 0.55 })),
      { d: 'M20 428Q42 422 66 426', dur: 0.4 },
      { d: 'M232 428Q256 422 282 426', dur: 0.4 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 荷塘 */

export const summerPond: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const petalCount = pick(rng, [7, 8, 9] as const);
  const padCount = int(rng, 2, 3);
  const fishCount = int(rng, 0, 2);
  const hasDragonfly = chance(rng, 0.7);
  const lotusX = range(rng, 140, 164);
  const lotusY = range(rng, 286, 310);
  const budSide = chance(rng, 0.5) ? 1 : -1;

  const pads: Array<{ cx: number; cy: number; rx: number; ry: number }> = [
    { cx: 104, cy: 398, rx: 40, ry: 12 },
    { cx: 206, cy: 408, rx: 30, ry: 9 },
    { cx: 58, cy: 414, rx: 22, ry: 7 }
  ].slice(0, padCount);

  const padPaths = pads.map((p) => ellipsePath(p.cx, p.cy, p.rx, p.ry));
  const padLines = pads.map((p) => {
    const notchX = p.cx + p.rx * 0.86;
    return `M${p.cx} ${p.cy}L${notchX.toFixed(1)} ${(p.cy - p.ry * 0.5).toFixed(1)}M${(p.cx - p.rx * 0.35).toFixed(1)} ${p.cy}q${(p.rx * 0.35).toFixed(1)} ${-p.ry * 0.7} ${(p.rx * 0.7).toFixed(1)} 0`;
  });

  const lotusPetals: SceneShape[] = [];
  for (let i = 0; i < petalCount; i++) {
    const angle = -72 + (i / (petalCount - 1)) * 144;
    lotusPetals.push({ tag: 'path', d: petalPath(angle, 8, 46, 10), className: 'gold' });
  }
  for (let i = 0; i < 4; i++) {
    const angle = -48 + (i / 3) * 96;
    lotusPetals.push({ tag: 'path', d: petalPath(angle, 6, 30, 8), className: 'gold' });
  }
  lotusPetals.push({ tag: 'circle', cx: 0, cy: -4, r: 6, className: 'gold gold-fill' });

  const decor: SceneDecor[] = [
    {
      at: 3.0,
      mode: 'pop',
      sway: 'blossom',
      transform: `translate(${lotusX.toFixed(1)} ${lotusY.toFixed(1)})`,
      shapes: lotusPetals
    },
    {
      at: 3.25,
      mode: 'pop',
      sway: 'blossom',
      transform: `translate(${(lotusX + budSide * 64).toFixed(1)} 336)`,
      shapes: [
        { tag: 'path', d: 'M0 0C-10 -12 -8 -28 0 -38C8 -28 10 -12 0 0Z', className: 'gold' },
        { tag: 'path', d: 'M-2 -10Q0 -24 2 -30', className: 'gold' }
      ]
    }
  ];

  for (let i = 0; i < fishCount; i++) {
    const fx = i === 0 ? 92 : 212;
    const fy = i === 0 ? 418 : 402;
    decor.push({
      at: 3.4 + i * 0.1,
      mode: 'pop',
      sway: 'twinkle',
      transform: `translate(${fx} ${fy})`,
      shapes: [
        { tag: 'path', d: 'M0 0Q8 -6 16 0Q8 6 0 0M16 0L22 -5V5Z', className: 'gold' },
        { tag: 'circle', cx: 4, cy: -1, r: 1, className: 'ink-dot' }
      ]
    });
  }

  if (hasDragonfly) {
    decor.push({
      at: 3.45,
      mode: 'pop',
      sway: 'twinkle',
      transform: `translate(${range(rng, 204, 246).toFixed(1)} ${range(rng, 180, 218).toFixed(1)}) rotate(${range(rng, -16, 16)})`,
      shapes: [
        { tag: 'path', d: 'M0 0V30', className: 'gold' },
        { tag: 'path', d: 'M0 4L-16 -6L-4 6M0 4L16 -6L4 6M0 14L-13 8L-3 16M0 14L13 8L3 16', className: 'gold' },
        { tag: 'circle', cx: 0, cy: -2, r: 2, className: 'ink-dot' }
      ]
    });
  }

  decor.push({
    at: 3.3,
    mode: 'fade',
    sway: 'grass',
    shapes: [
      { tag: 'path', d: grassTuft(38, 38, -4), className: 'grass-line' },
      { tag: 'path', d: grassTuft(52, 28, -2), className: 'grass-line' },
      { tag: 'path', d: grassTuft(258, 36, 4), className: 'grass-line' },
      { tag: 'path', d: grassTuft(244, 26, 2), className: 'grass-line' }
    ]
  });

  return {
    label: '荷叶间盛开的荷花与游鱼',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 112, ry: 5 },
    fills: [
      { d: 'M18 404Q150 374 282 404Q150 442 18 404Z', className: 'scene-fill' },
      ...padPaths.map((d) => ({ d, className: 'canopy-fill' }))
    ],
    lines: [
      { d: 'M18 404Q150 374 282 404Q150 442 18 404Z', dur: 1.2 },
      { d: `M${lotusX.toFixed(1)} 408Q${(lotusX - 4).toFixed(1)} 370 ${lotusX.toFixed(1)} ${(lotusY + 8).toFixed(1)}`, dur: 0.9 },
      { d: `M${(lotusX + budSide * 64).toFixed(1)} 402Q${(lotusX + budSide * 58).toFixed(1)} 372 ${(lotusX + budSide * 64).toFixed(1)} 340`, dur: 0.7 },
      ...padPaths.map((d) => ({ d, dur: 0.8 })),
      ...padLines.map((d) => ({ d, dur: 0.5 })),
      { d: 'M50 386q18 -8 36 0M214 390q16 -6 32 0', dur: 0.5 },
      { d: 'M72 418q12 4 24 0M188 420q14 5 28 0', dur: 0.4 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 风铃 */

export const summerChime: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const tubeCount = pick(rng, [4, 5, 6] as const);
  const pendant = pick(rng, ['star', 'fish', 'leaf'] as const);
  const cloudCount = int(rng, 1, 2);
  const hasBirds = chance(rng, 0.6);
  const potLeaves = int(rng, 3, 5);
  const barY = range(rng, 98, 112);
  const barHalf = 50;

  const chimeShapes: SceneShape[] = [];
  const left = 150 - barHalf;
  const right = 150 + barHalf;
  chimeShapes.push({ tag: 'path', d: `M150 40V${barY.toFixed(1)}`, className: 'gold' });
  chimeShapes.push({ tag: 'path', d: `M${left} ${barY.toFixed(1)}Q150 ${(barY - 8).toFixed(1)} ${right} ${barY.toFixed(1)}` });
  chimeShapes.push({ tag: 'path', d: `M${left + 6} ${(barY + 6).toFixed(1)}Q150 ${(barY + 14).toFixed(1)} ${right - 6} ${(barY + 6).toFixed(1)}` });

  for (let i = 0; i < tubeCount; i++) {
    const x = left + 8 + (i / (tubeCount - 1)) * (right - left - 16);
    const stringEnd = barY + 34 + (i % 2) * 10 + range(rng, 0, 8);
    const tubeLen = range(rng, 54, 96);
    const tubeW = range(rng, 4.5, 6);
    chimeShapes.push({ tag: 'path', d: `M${x.toFixed(1)} ${(barY + 6).toFixed(1)}V${stringEnd.toFixed(1)}`, className: 'gold' });
    chimeShapes.push({
      tag: 'path',
      d: `M${(x - tubeW).toFixed(1)} ${stringEnd.toFixed(1)}V${(stringEnd + tubeLen).toFixed(1)}Q${x.toFixed(1)} ${(
        stringEnd +
        tubeLen +
        6
      ).toFixed(1)} ${(x + tubeW).toFixed(1)} ${(stringEnd + tubeLen).toFixed(1)}V${stringEnd.toFixed(1)}`,
      className: i % 2 === 0 ? 'paper-fill' : 'gold soft-fill'
    });
    if (i === Math.floor(tubeCount / 2)) {
      chimeShapes.push({ tag: 'circle', cx: x, cy: stringEnd + tubeLen + 20, r: 3, className: 'gold-dot' });
    }
  }

  const pendantY = barY + 188;
  if (pendant === 'star') {
    chimeShapes.push({ tag: 'path', d: `M150 ${(barY + 150).toFixed(1)}V${pendantY}`, className: 'gold' });
    chimeShapes.push({ tag: 'path', d: starPath(150, pendantY + 18, 16, 7, 5), className: 'gold soft-fill' });
  } else if (pendant === 'fish') {
    chimeShapes.push({ tag: 'path', d: `M150 ${(barY + 150).toFixed(1)}V${pendantY}`, className: 'gold' });
    chimeShapes.push({ tag: 'path', d: `M134 ${pendantY + 16}Q150 ${pendantY} 166 ${pendantY + 16}Q150 ${pendantY + 34} 134 ${pendantY + 16}ZM166 ${pendantY + 16}L178 ${pendantY + 6}V${pendantY + 26}Z`, className: 'gold' });
  } else {
    chimeShapes.push({ tag: 'path', d: `M150 ${(barY + 150).toFixed(1)}V${pendantY}`, className: 'gold' });
    chimeShapes.push({ tag: 'path', d: `M150 ${pendantY + 30}C134 ${pendantY + 24} 130 ${pendantY + 4} 150 ${pendantY} C170 ${pendantY + 4} 166 ${pendantY + 24} 150 ${pendantY + 30}Z`, className: 'gold soft-fill' });
    chimeShapes.push({ tag: 'path', d: `M150 ${pendantY + 4}V${pendantY + 26}`, className: 'gold' });
  }

  const decor: SceneDecor[] = [
    ...sample(
      rng,
      [
        [42, 76, 0.9],
        [212, 62, 0.8],
        [46, 170, 0.65]
      ] as const,
      cloudCount
    ).map(([x, y, s], index) => ({
      at: 2.25 + index * 0.15,
      mode: 'fade' as const,
      sway: 'cloud' as const,
      shapes: [{ tag: 'path' as const, d: cloudPath(x, y, s), className: 'cloud-line' }]
    })),
    {
      at: 2.9,
      mode: 'fade',
      sway: 'bell',
      shapes: chimeShapes
    },
    {
      at: 3.25,
      mode: 'fade',
      shapes: [
        { tag: 'path', d: 'M40 238q18 -10 36 0M222 214q14 -8 28 0M56 262q12 -6 24 0', className: 'wind-line' }
      ]
    }
  ];

  if (hasBirds) {
    decor.push({
      at: 3.35,
      mode: 'pop',
      sway: 'gull',
      transform: 'translate(60 134)',
      shapes: [gull(0, 0, 0.8)]
    });
  }

  const potLeavesShapes: SceneShape[] = [];
  for (let i = 0; i < potLeaves; i++) {
    const angle = -60 + (i / Math.max(1, potLeaves - 1)) * 120;
    potLeavesShapes.push({ tag: 'path', d: petalPath(angle, 8, range(rng, 34, 48), 7), className: 'gold' });
  }
  decor.push({
    at: 3.15,
    mode: 'pop',
    sway: 'blossom',
    transform: 'translate(150 382)',
    shapes: potLeavesShapes
  });

  return {
    label: '屋檐下随风轻摆的风铃与盆栽',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 62, ry: 4.5 },
    fills: [
      { d: 'M126 382H174L168 424H132Z', className: 'scene-fill' }
    ],
    lines: [
      { d: 'M150 40V48', dur: 0.3 },
      { d: 'M24 44Q60 34 96 44M204 44Q240 34 276 44', dur: 0.7 },
      { d: 'M126 382H174L168 424H132Z', dur: 0.9 },
      { d: 'M124 382H176', dur: 0.4 },
      { d: 'M134 398H166', dur: 0.4 },
      { d: 'M28 428Q58 422 88 426', dur: 0.4 },
      { d: 'M212 428Q242 422 272 426', dur: 0.4 }
    ],
    decor
  };
};

/* ---------------------------------------------------------- 沙滩遮阳伞 */

export const summerBeach: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const canopyR = range(rng, 62, 72);
  const cx = range(rng, 178, 196);
  const baseY = 416;
  const panelCount = pick(rng, [6, 7, 8] as const);
  const sunLeft = chance(rng, 0.5);
  const cloudCount = int(rng, 1, 3);
  const gullCount = int(rng, 1, 2);
  const hasStarfish = chance(rng, 0.65);
  const hasCastle = chance(rng, 0.55);

  const topY = 142;
  const canopyLeft = cx - canopyR;
  const canopyRight = cx + canopyR;
  const bottomY = topY + canopyR * 0.9;

  const ribs: SceneShape[] = [];
  for (let i = 1; i < panelCount; i++) {
    const t = i / panelCount;
    const bx = canopyLeft + t * (canopyRight - canopyLeft);
    const curveX = canopyLeft + t * (canopyRight - canopyLeft);
    ribs.push({
      tag: 'path',
      d: `M${cx} ${topY}Q${curveX.toFixed(1)} ${(topY + canopyR * 0.5).toFixed(1)} ${bx.toFixed(1)} ${bottomY.toFixed(1)}`,
      className: 'gold'
    });
  }

  const scallop = Array.from({ length: panelCount }, (_, i) => {
    const x1 = canopyLeft + (i / panelCount) * (canopyRight - canopyLeft);
    const x2 = canopyLeft + ((i + 1) / panelCount) * (canopyRight - canopyLeft);
    const mid = (x1 + x2) / 2;
    return `Q${mid.toFixed(1)} ${(bottomY + 13).toFixed(1)} ${x2.toFixed(1)} ${bottomY.toFixed(1)}`;
  }).join('');

  const umbrellaShapes: SceneShape[] = [
    { tag: 'path', d: `M${cx} ${topY}V${baseY}` },
    { tag: 'path', d: `M${canopyLeft} ${bottomY}Q${cx - canopyR * 0.9} ${topY + 10} ${cx} ${topY}Q${cx + canopyR * 0.9} ${topY + 10} ${canopyRight} ${bottomY}${scallop}Z`, className: 'canopy-fill' },
    ...ribs,
    { tag: 'path', d: `M${cx - 8} ${baseY}H${cx + 8}` }
  ];

  const decor: SceneDecor[] = [
    {
      at: 2.15,
      mode: 'sun',
      transform: `translate(${sunLeft ? 62 : 236} 92)`,
      shapes: [
        { tag: 'circle', cx: 0, cy: 0, r: 20, className: 'gold' },
        { tag: 'circle', cx: 0, cy: 0, r: 11, className: 'gold' },
        ...Array.from({ length: 10 }, (_, i) => {
          const angle = (i / 10) * Math.PI * 2;
          return {
            tag: 'line' as const,
            x1: Math.cos(angle) * 25,
            y1: Math.sin(angle) * 25,
            x2: Math.cos(angle) * 34,
            y2: Math.sin(angle) * 34,
            className: 'gold'
          };
        })
      ]
    },
    ...sample(
      rng,
      [
        [42, 110, 0.9],
        [196, 66, 0.8],
        [44, 198, 0.65]
      ] as const,
      cloudCount
    ).map(([x, y, s], index) => ({
      at: 2.3 + index * 0.14,
      mode: 'fade' as const,
      sway: 'cloud' as const,
      shapes: [{ tag: 'path' as const, d: cloudPath(x, y, s), className: 'cloud-line' }]
    })),
    ...sample(
      rng,
      [
        [58, 156],
        [214, 128],
        [110, 200]
      ] as const,
      gullCount
    ).map(([x, y], index) => ({
      at: 2.65 + index * 0.12,
      mode: 'pop' as const,
      sway: 'gull' as const,
      transform: `translate(${x} ${y})`,
      shapes: [gull(0, 0)]
    })),
    {
      at: 2.85,
      mode: 'draw',
      transform: `rotate(${range(rng, -7, 7).toFixed(1)} ${cx} ${baseY})`,
      step: 0.11,
      shapes: umbrellaShapes
    },
    {
      at: 3.35,
      mode: 'pop',
      sway: 'twinkle',
      transform: `translate(${(cx + 42).toFixed(1)} 404)`,
      shapes: [
        { tag: 'circle', cx: 0, cy: 0, r: 15, className: 'paper-fill' },
        { tag: 'path', d: 'M-15 0Q0 -8 15 0M0 -15Q-8 0 0 15M0 -15Q8 0 0 15', className: 'gold' }
      ]
    }
  ];

  if (hasStarfish) {
    decor.push({
      at: 3.5,
      mode: 'pop',
      sway: 'twinkle',
      transform: 'translate(72 412) rotate(-12)',
      shapes: [{ tag: 'path', d: starPath(0, 0, 12, 5, 5), className: 'gold soft-fill' }]
    });
  }

  const lines = [
    { d: 'M0 350H300', dur: 1.0 },
    { d: 'M0 372Q18 364 36 372T72 372T108 372T144 372T180 372T216 372T252 372T288 372T300 372', dur: 1.3 },
    { d: 'M18 428Q90 406 166 414Q236 420 284 406', dur: 1.0 },
    { d: 'M40 408H122L132 428H30Z', dur: 0.8 },
    { d: 'M40 408H122M52 408L50 428M84 408L84 428M112 408L114 428', dur: 0.5 },
    { d: 'M50 418H120', dur: 0.4 }
  ];

  if (hasCastle) {
    lines.push(
      { d: 'M36 392V372H50V380H60V372H74V392', dur: 0.6 },
      { d: 'M36 392H74M50 372V360M60 372V360', dur: 0.4 }
    );
  }

  return {
    label: '沙滩上的遮阳伞、海浪与海鸥',
    flip,
    shadow: { cx: 150, cy: GROUND, rx: 108, ry: 4.5 },
    lines,
    decor
  };
};

/* ---------------------------------------------------------- 夏夜露营 */

export const summerCamp: SceneBuilder = (rng) => {
  const flip = chance(rng, 0.5);
  const starCount = int(rng, 7, 10);
  const fireflyCount = int(rng, 4, 6);
  const treeCount = int(rng, 1, 2);
  const flameHeight = range(rng, 26, 40);
  const hasMoon = chance(rng, 0.8);
  const logCount = int(rng, 2, 3);

  const tent = 'M54 420L140 276L226 420Z';
  const door = 'M116 420L140 330L164 420';
  const fireX = 232;
  const fireY = 414;

  const stars = sample(
    rng,
    [
      [40, 60],
      [78, 104],
      [122, 52],
      [188, 48],
      [238, 90],
      [270, 136],
      [54, 156],
      [104, 146],
      [196, 126]
    ] as const,
    starCount
  );

  const decor: SceneDecor[] = [
    ...stars.map(([x, y], index) => ({
      at: 2.2 + index * 0.05,
      mode: 'pop' as const,
      sway: 'twinkle' as const,
      transform: `translate(${x} ${y})`,
      shapes: [{ tag: 'path' as const, d: sparklePath(0, 0, range(rng, 3.5, 6)), className: 'gold' }]
    }))
  ];

  if (hasMoon) {
    decor.push({
      at: 2.35,
      mode: 'fade',
      sway: 'twinkle',
      transform: 'translate(0 0)',
      shapes: [{ tag: 'path', d: 'M228 72A36 36 0 1 0 262 130A30 30 0 0 1 228 72Z', className: 'gold soft-fill' }]
    });
  }

  decor.push({
    at: 2.85,
    mode: 'draw',
    step: 0.12,
    shapes: [
      { tag: 'path', d: tent, dur: 1.2, className: 'canopy-fill' },
      { tag: 'path', d: 'M140 276L226 420', dur: 0.8 },
      { tag: 'path', d: door, dur: 0.8, className: 'paper-fill' },
      { tag: 'path', d: 'M140 330L154 420', dur: 0.5 },
      { tag: 'path', d: 'M140 276V254L160 262L140 270', dur: 0.5, className: 'gold soft-fill' }
    ]
  });

  decor.push({
    at: 3.1,
    mode: 'pop',
    sway: 'twinkle',
    transform: `translate(${fireX} ${fireY})`,
    shapes: [
      { tag: 'path', d: `M0 0C-18 -8 -12 -${flameHeight * 0.7} -2 -${flameHeight}C6 -${flameHeight * 0.55} 16 -10 0 0Z`, className: 'gold soft-fill' },
      { tag: 'path', d: `M0 0C-8 -4 -6 -${flameHeight * 0.45} 0 -${flameHeight * 0.62}C6 -${flameHeight * 0.4} 8 -4 0 0Z`, className: 'gold' }
    ]
  });

  decor.push({
    at: 3.35,
    mode: 'pop',
    sway: 'twinkle',
    transform: `translate(${fireX} ${fireY - flameHeight - 8})`,
    shapes: [
      { tag: 'path', d: sparklePath(0, 0, 5), className: 'gold' },
      { tag: 'path', d: sparklePath(-18, -14, 3.2), className: 'gold' },
      { tag: 'path', d: sparklePath(16, -20, 3.8), className: 'gold' }
    ]
  });

  decor.push(
    ...sample(
      rng,
      [
        [86, 356],
        [176, 372],
        [268, 344],
        [60, 310],
        [202, 316],
        [246, 260]
      ] as const,
      fireflyCount
    ).map(([x, y], index) => ({
      at: 3.45 + index * 0.08,
      mode: 'pop' as const,
      sway: 'twinkle' as const,
      shapes: [{ tag: 'circle' as const, cx: x, cy: y, r: 2.2, className: 'gold-dot' }]
    }))
  );

  decor.push({
    at: 3.4,
    mode: 'fade',
    sway: 'grass',
    shapes: [
      { tag: 'path', d: grassTuft(34, 22, -3), className: 'grass-line' },
      { tag: 'path', d: grassTuft(268, 20, 3), className: 'grass-line' }
    ]
  });

  const lines = [
    { d: 'M12 428Q80 412 150 420Q220 426 288 414', dur: 1.0 },
    { d: `M${fireX - 24} ${fireY + 2}L${fireX + 22} ${fireY + 12}`, dur: 0.5 },
    ...(logCount >= 2 ? [{ d: `M${fireX - 22} ${fireY + 12}L${fireX + 20} ${fireY}`, dur: 0.5 }] : []),
    ...(logCount >= 3 ? [{ d: `M${fireX - 10} ${fireY + 18}L${fireX + 12} ${fireY + 4}`, dur: 0.4 }] : [])
  ];

  if (treeCount >= 1) {
    lines.push(
      { d: 'M26 424L12 424L24 376L18 376L28 332L38 376L32 376L44 424Z', dur: 0.8 },
      { d: 'M28 424V410', dur: 0.3 }
    );
  }
  if (treeCount >= 2) {
    lines.push(
      { d: 'M66 424L54 424L64 390L59 390L68 356L77 390L72 390L82 424Z', dur: 0.7 }
    );
  }

  return {
    label: '星空下亮着篝火的露营帐篷',
    flip,
    shadow: { cx: 140, cy: GROUND, rx: 110, ry: 5 },
    fills: [{ d: tent, className: 'canopy-fill' }],
    lines,
    decor
  };
};
