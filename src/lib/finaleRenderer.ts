import {
  FINALE_STAR,
  FINALE_TREE,
  type FinaleLightTone,
  type FinaleScenePlan
} from './finaleScene';
import { hashSeed, mulberry32 } from './random';

/**
 * 终章的画笔：只在原生 Canvas 2D 上画。
 * 静态树先画进离屏画布，每帧只重画灯、顶星、雪与薄尘。
 */

interface Point {
  x: number;
  y: number;
}

interface Bough {
  start: Point;
  c1: Point;
  c2: Point;
  tip: Point;
  layer: 0 | 1 | 2;
  tier: number;
  tierT: number;
  reach: number;
  side: -1 | 1;
  length: number;
}

interface StrokeBatch {
  color: string;
  width: number;
  points: number[];
}

interface Snowflake {
  x: number;
  y: number;
  size: number;
  speed: number;
  sway: number;
  swaySpeed: number;
  phase: number;
  alpha: number;
}

interface Mote {
  x: number;
  y: number;
  size: number;
  speed: number;
  sway: number;
  swaySpeed: number;
  phase: number;
  alpha: number;
}

interface Sparkle {
  x: number;
  y: number;
  size: number;
  rise: number;
  sway: number;
  swaySpeed: number;
  phase: number;
  twinkleSpeed: number;
  rotation: number;
  tone: number;
}

interface PaperSnowflake {
  x: number;
  y: number;
  size: number;
  fall: number;
  sway: number;
  swaySpeed: number;
  phase: number;
  rotation: number;
  spin: number;
  alpha: number;
  tone: number;
}

interface BokehLight {
  x: number;
  y: number;
  radius: number;
  rise: number;
  sway: number;
  swaySpeed: number;
  phase: number;
  alpha: number;
  tone: number;
}

export interface FinaleDrawOptions {
  /** 当前是否直接显示完整静止画面 */
  reduced: boolean;
  /** 自进入终章起累计的秒数；只在没有暂停时增长 */
  entryElapsed: number;
  pointerX: number;
  pointerY: number;
}

export interface FinalePainter {
  draw(time: number, options: FinaleDrawOptions): void;
}

const TAU = Math.PI * 2;
const STROKE_SAMPLES = 22;

const PALETTES = {
  back: [
    'rgba(152,165,150,.42)',
    'rgba(141,156,142,.44)',
    'rgba(130,148,134,.42)',
    'rgba(117,138,124,.38)'
  ],
  mid: [
    'rgba(111,134,116,.58)',
    'rgba(121,143,123,.54)',
    'rgba(131,151,128,.48)',
    'rgba(143,159,132,.42)',
    'rgba(155,166,139,.34)'
  ],
  front: [
    'rgba(89,114,96,.58)',
    'rgba(103,127,107,.52)',
    'rgba(119,140,117,.45)',
    'rgba(139,154,126,.36)',
    'rgba(163,168,139,.27)'
  ]
} as const;

const RIM_LIGHTS = [
  'rgba(188,154,97,.44)',
  'rgba(205,173,112,.34)',
  'rgba(230,214,173,.4)',
  'rgba(112,134,116,.36)'
] as const;

const BULB_COLORS: Record<FinaleLightTone, string> = {
  amber: '#c79551',
  gold: '#bd8a45',
  ivory: '#d3aa69',
  rose: '#c47c71'
};

const BULB_GLOWS: Record<FinaleLightTone, readonly [string, string]> = {
  amber: ['rgba(255,238,193,.95)', 'rgba(239,185,103,.30)'],
  gold: ['rgba(255,228,167,.95)', 'rgba(228,166,86,.28)'],
  ivory: ['rgba(255,246,216,.95)', 'rgba(238,201,132,.24)'],
  rose: ['rgba(255,229,211,.92)', 'rgba(213,143,113,.24)']
};

const SPARKLE_TONES = ['#c5a168', '#95a996', '#c69389'] as const;
const FLAKE_TONES = ['#b39a72', '#98aa99'] as const;

const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));
const smoothstep = (value: number): number => {
  const v = clamp(value, 0, 1);
  return v * v * (3 - 2 * v);
};

function physicalCanvasSize(width: number, height: number): { width: number; height: number; dpr: number } {
  const rawDpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  let dpr = Math.min(2, Math.max(1, rawDpr));
  const budget = 12_000_000;
  if (width * height * dpr * dpr > budget) {
    dpr = Math.sqrt(budget / (width * height));
  }
  return {
    width: Math.max(1, Math.round(width * dpr)),
    height: Math.max(1, Math.round(height * dpr)),
    dpr
  };
}

function cubicAt(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  const b0 = u * u * u;
  const b1 = 3 * u * u * t;
  const b2 = 3 * u * t * t;
  const b3 = t * t * t;
  return {
    x: b0 * p0.x + b1 * p1.x + b2 * p2.x + b3 * p3.x,
    y: b0 * p0.y + b1 * p1.y + b2 * p2.y + b3 * p3.y
  };
}

function cubicTangent(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y)
  };
}

function addStroke(
  batches: Map<string, StrokeBatch>,
  color: string,
  width: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): void {
  const key = `${color}|${width.toFixed(2)}`;
  let batch = batches.get(key);
  if (!batch) {
    batch = { color, width, points: [] };
    batches.set(key, batch);
  }
  batch.points.push(x1, y1, x2, y2);
}

function tierY(t: number): number {
  return FINALE_TREE.topY + 36 + Math.pow(t, 1.07) * (FINALE_TREE.bottomY - FINALE_TREE.topY - 74);
}

function tierReach(t: number): number {
  return 48 + Math.pow(t, 0.86) * FINALE_TREE.halfWidth;
}

function makeBough(
  rng: () => number,
  tier: number,
  side: -1 | 1,
  layer: 0 | 1 | 2
): Bough {
  const tierT = tier / (FINALE_TREE.tiers - 1);
  const y = tierY(tierT);
  const fullReach = tierReach(tierT);
  const cx = FINALE_TREE.centerX;
  const factor =
    layer === 0
      ? 0.96 + rng() * 0.11
      : layer === 1
        ? 0.9 + rng() * 0.12
        : 0.62 + rng() * 0.25;
  const reach = fullReach * factor;
  const startY =
    y +
    (layer === 0 ? -26 + rng() * 42 : layer === 1 ? 2 + rng() * 17 : 25 + rng() * 25);
  // 枝根略越过主干中线，左右枝叶在中心自然交错，不会露出一根笔直的柱子
  const start: Point = { x: cx - side * (2 + rng() * 8), y: startY };
  const droop =
    layer === 0 ? 6 + rng() * 28 : layer === 1 ? 19 + rng() * 27 : 29 + rng() * 24;
  const tip: Point = { x: cx + side * reach, y: startY + droop };
  const c1: Point = {
    x: start.x + side * reach * 0.27,
    y: startY - (layer === 0 ? 7 : 4 + rng() * 10)
  };
  const c2: Point = {
    x: start.x + side * reach * 0.67,
    y: tip.y + (rng() - 0.5) * 18
  };
  return {
    start,
    c1,
    c2,
    tip,
    layer,
    tier,
    tierT,
    reach,
    side,
    length: Math.hypot(tip.x - start.x, tip.y - start.y) * 1.1
  };
}

function needleColor(
  rng: () => number,
  layer: 0 | 1 | 2,
  y: number,
  originY: number
): { color: string; width: number } {
  const palette =
    layer === 0 ? PALETTES.back : layer === 1 ? PALETTES.mid : PALETTES.front;
  const upward = y < originY - 0.5;
  const highlightChance = layer === 0 ? 0.015 : layer === 1 ? 0.085 : 0.19;
  if (upward && rng() < highlightChance) {
    return {
      color: RIM_LIGHTS[Math.floor(rng() * RIM_LIGHTS.length)],
      width: 0.92
    };
  }
  return {
    color: palette[Math.floor(rng() * palette.length)],
    width: layer === 0 ? 0.95 : layer === 1 ? 1.1 : 1.02
  };
}

function addNeedle(
  batches: Map<string, StrokeBatch>,
  rng: () => number,
  layer: 0 | 1 | 2,
  origin: Point,
  angle: number,
  length: number
): void {
  const x2 = origin.x + Math.cos(angle) * length;
  const y2 = origin.y + Math.sin(angle) * length;
  const style = needleColor(rng, layer, y2, origin.y);
  addStroke(batches, style.color, style.width, origin.x, origin.y, x2, y2);
}

function drawStem(
  ctx: CanvasRenderingContext2D,
  bough: Bough
): void {
  const points: Point[] = [];
  for (let i = 0; i <= STROKE_SAMPLES; i++) {
    points.push(cubicAt(bough.start, bough.c1, bough.c2, bough.tip, i / STROKE_SAMPLES));
  }
  const palette =
    bough.layer === 0
      ? ['#a8b4a7', '#a1afa2', '#9daa9e']
      : bough.layer === 1
        ? ['#a3aa97', '#9da997', '#94a493']
        : ['#919f8c', '#98a690', '#8fa18d'];
  const baseWidth =
    bough.layer === 0 ? 1.4 : bough.layer === 1 ? 3.2 + bough.tierT * 1.8 : 1.8 + bough.tierT;
  ctx.lineCap = 'round';
  for (let i = 0; i < STROKE_SAMPLES; i++) {
    const t = i / (STROKE_SAMPLES - 1);
    const color = palette[Math.min(palette.length - 1, Math.floor(t * palette.length))];
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.42 + baseWidth * Math.pow(1 - t, 0.78);
    ctx.beginPath();
    ctx.moveTo(points[i].x, points[i].y);
    ctx.lineTo(points[i + 1].x, points[i + 1].y);
    ctx.stroke();
  }
}

function needleFan(
  batches: Map<string, StrokeBatch>,
  rng: () => number,
  origin: Point,
  tangentAngle: number,
  length: number,
  layer: 0 | 1 | 2,
  compact: boolean
): void {
  const perSide = compact ? 1 : 2;
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < perSide; i++) {
      const spread = 0.58 + rng() * 0.74;
      const angle = tangentAngle + side * spread + (rng() - 0.5) * 0.18;
      const scale = (0.58 + rng() * 0.8) * (compact ? 1.08 : 1);
      addNeedle(batches, rng, layer, origin, angle, length * scale);
    }
  }
}

function drawBough(
  ctx: CanvasRenderingContext2D,
  bough: Bough,
  rng: () => number,
  batches: Map<string, StrokeBatch>,
  compact: boolean
): void {
  drawStem(ctx, bough);

  const step = compact ? 5.1 : 3.75;
  const positions = Math.max(5, Math.round(bough.length / step));
  const needleBase =
    (bough.layer === 0 ? 16.5 : bough.layer === 1 ? 17.5 : 15.5) +
    bough.tierT * 6.5;
  for (let i = 0; i <= positions; i++) {
    const t = 0.08 + (i / positions) * 0.92;
    const at = cubicAt(bough.start, bough.c1, bough.c2, bough.tip, t);
    const tangent = cubicTangent(bough.start, bough.c1, bough.c2, bough.tip, t);
    const angle = Math.atan2(tangent.y, tangent.x);
    const length = needleBase * (1 - t * 0.17);
    needleFan(batches, rng, at, angle, length, bough.layer, compact);
  }
  // 枝梢向前的一小簇针叶，让轮廓不是整齐的端点
  const tipAngle = Math.atan2(
    bough.tip.y - bough.c2.y,
    bough.tip.x - bough.c2.x
  );
  for (let i = 0; i < (compact ? 2 : 4); i++) {
    addNeedle(
      batches,
      rng,
      bough.layer,
      bough.tip,
      tipAngle + (i - 1.5) * 0.23 + (rng() - 0.5) * 0.14,
      needleBase * (0.55 + rng() * 0.35)
    );
  }
  if (bough.layer === 0) return;

  const twigCount = compact
    ? bough.layer === 1
      ? 4
      : 2
    : bough.layer === 1
      ? 7
      : 5;
  for (let twig = 0; twig < twigCount; twig++) {
    const s = 0.2 + ((twig + 0.5) / twigCount) * 0.68 + (rng() - 0.5) * 0.05;
    const base = cubicAt(bough.start, bough.c1, bough.c2, bough.tip, s);
    const tangent = cubicTangent(bough.start, bough.c1, bough.c2, bough.tip, s);
    const stemAngle = Math.atan2(tangent.y, tangent.x);
    const turn = (twig % 2 === 0 ? 1 : -1) * (0.66 + rng() * 0.36);
    const direction = stemAngle + turn;
    const twigLength =
      (bough.layer === 1 ? 45 : 32) *
      (0.6 + bough.tierT * 0.65) *
      (0.74 + rng() * 0.54) *
      (1.15 - s * 0.38);
    const tip = {
      x: base.x + Math.cos(direction) * twigLength,
      y: base.y + Math.sin(direction) * twigLength
    };
    const bend = (rng() - 0.5) * 0.55;
    const c1 = {
      x: base.x + Math.cos(direction + bend) * twigLength * 0.46,
      y: base.y + Math.sin(direction + bend) * twigLength * 0.46
    };
    const c2 = {
      x: base.x + Math.cos(direction) * twigLength * 0.8,
      y: base.y + Math.sin(direction) * twigLength * 0.8
    };
    ctx.strokeStyle = bough.layer === 1 ? '#a1ab99' : '#93a48f';
    ctx.lineWidth = 0.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.quadraticCurveTo(c1.x, c1.y, tip.x, tip.y);
    ctx.stroke();

    const twigPositions = Math.max(3, Math.round(twigLength / step));
    for (let i = 0; i <= twigPositions; i++) {
      const wt = 0.12 + (i / twigPositions) * 0.88;
      const at = cubicAt(base, c1, c2, tip, wt);
      const derivative = cubicTangent(base, c1, c2, tip, wt);
      const angle = Math.atan2(derivative.y, derivative.x);
      const length = needleBase * (0.76 - wt * 0.14);
      needleFan(batches, rng, at, angle, length, bough.layer, compact);
    }
    for (let i = 0; i < 3; i++) {
      addNeedle(
        batches,
        rng,
        bough.layer,
        tip,
        direction + (i - 1) * 0.3 + (rng() - 0.5) * 0.18,
        needleBase * (0.5 + rng() * 0.25)
      );
    }
  }
}

function flushBatches(ctx: CanvasRenderingContext2D, batches: Map<string, StrokeBatch>): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (const batch of batches.values()) {
    if (!batch.points.length) continue;
    ctx.strokeStyle = batch.color;
    ctx.lineWidth = batch.width;
    ctx.beginPath();
    for (let i = 0; i < batch.points.length; i += 4) {
      ctx.moveTo(batch.points[i], batch.points[i + 1]);
      ctx.lineTo(batch.points[i + 2], batch.points[i + 3]);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawTrunk(ctx: CanvasRenderingContext2D): void {
  const gradient = ctx.createLinearGradient(458, 0, 545, 0);
  gradient.addColorStop(0, '#b3a48e');
  gradient.addColorStop(0.46, '#cbbca5');
  gradient.addColorStop(0.72, '#b7a48b');
  gradient.addColorStop(1, '#a49782');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(493, 724);
  ctx.bezierCurveTo(491, 838, 489, 932, 481, 1022);
  ctx.bezierCurveTo(477, 1071, 465, 1106, 452, 1132);
  ctx.lineTo(550, 1132);
  ctx.bezierCurveTo(537, 1094, 530, 1046, 525, 990);
  ctx.bezierCurveTo(519, 912, 512, 820, 508, 724);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.strokeStyle = 'rgba(105,91,70,.24)';
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  const bark = [
    [501, 792, 495, 902],
    [495, 938, 487, 1028],
    [514, 850, 520, 980],
    [485, 1010, 476, 1112],
    [536, 997, 543, 1098],
    [507, 910, 510, 1034]
  ];
  for (const [x1, y1, x2, y2] of bark) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo((x1 + x2) / 2 + 3, (y1 + y2) / 2, x2, y2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,250,239,.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(505, 790);
  ctx.bezierCurveTo(511, 874, 515, 948, 527, 1028);
  ctx.stroke();
  ctx.restore();
}

function drawTree(ctx: CanvasRenderingContext2D, plan: FinaleScenePlan): void {
  const compact = plan.compact;
  const batches = new Map<string, StrokeBatch>();

  // 树干先压在最后面，前枝与后枝会自然盖住它，只从缝隙里透出一点木色
  drawTrunk(ctx);

  // 后层枝叶先铺出暗部体积
  const backRng = mulberry32(hashSeed(plan.seed ^ 0x1b6a7c));
  for (let tier = FINALE_TREE.tiers - 1; tier >= 0; tier--) {
    for (const side of [-1, 1] as const) {
      const bough = makeBough(backRng, tier, side, 0);
      drawBough(ctx, bough, backRng, batches, compact);
    }
  }
  flushBatches(ctx, batches);
  batches.clear();

  // 主枝由下往上叠，上层的枝叶自然压在下层根部
  const mainRng = mulberry32(hashSeed(plan.seed ^ 0x73be1d));
  for (let tier = FINALE_TREE.tiers - 1; tier >= 0; tier--) {
    for (const layer of [1, 2] as const) {
      for (const side of [-1, 1] as const) {
        const bough = makeBough(mainRng, tier, side, layer);
        drawBough(ctx, bough, mainRng, batches, compact);
      }
    }
  }
  flushBatches(ctx, batches);
}

function drawTreeTrinkets(ctx: CanvasRenderingContext2D, plan: FinaleScenePlan): void {
  const rng = mulberry32(hashSeed(plan.seed ^ 0x0ba0b1e5));
  const count = plan.compact ? 10 : 20;
  const ballTones = [
    { hi: '#f2dfb6', mid: '#caa76e', low: '#9d7848' },
    { hi: '#f2d9d0', mid: '#c98d84', low: '#9f665e' },
    { hi: '#e7ecdf', mid: '#a9b7a6', low: '#7d927f' },
    { hi: '#faf4e4', mid: '#d9c9a7', low: '#aa9671' }
  ] as const;
  const starTones = ['#c8a364', '#d1b681', '#b8857c'] as const;

  for (let i = 0; i < count; i++) {
    const designY = 286 + Math.pow(rng(), 0.86) * 704;
    const progress = Math.max(0, Math.min(1, (designY - 202) / 900));
    const reach = 48 + Math.pow(progress, 0.86) * FINALE_TREE.halfWidth;
    const side = i % 2 === 0 ? -1 : 1;
    const x = FINALE_TREE.centerX + side * reach * (0.38 + rng() * 0.5) + (rng() - 0.5) * 18;
    const y = designY + (rng() - 0.5) * 18;
    const kind = i % 6 === 0 ? 'star' : i % 9 === 0 ? 'berry' : 'ball';
    const radius = kind === 'star' ? 6.5 + rng() * 3.6 : kind === 'berry' ? 5 + rng() * 2 : 5.6 + rng() * 4.3;

    ctx.save();
    ctx.strokeStyle = 'rgba(124, 105, 77, .3)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x + radius * 0.18, y - radius - 9);
    ctx.quadraticCurveTo(x + radius * 0.08, y - radius * 0.5, x, y - radius * 0.82);
    ctx.stroke();

    if (kind === 'star') {
      const color = starTones[Math.floor(rng() * starTones.length)];
      ctx.beginPath();
      for (let p = 0; p < 10; p++) {
        const rr = p % 2 === 0 ? radius : radius * 0.43;
        const angle = -Math.PI / 2 + (p * Math.PI) / 5;
        const px = x + Math.cos(angle) * rr;
        const py = y + Math.sin(angle) * rr;
        if (p === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.86;
      ctx.fill();
      ctx.globalAlpha = 0.56;
      ctx.strokeStyle = 'rgba(129, 100, 64, .62)';
      ctx.lineWidth = 0.75;
      ctx.lineJoin = 'round';
      ctx.stroke();
    } else if (kind === 'berry') {
      ctx.fillStyle = '#b97a72';
      const berries = [
        [-radius * 0.34, -radius * 0.08, radius * 0.52],
        [radius * 0.34, -radius * 0.14, radius * 0.5],
        [radius * 0.03, radius * 0.34, radius * 0.54]
      ] as const;
      for (const [dx, dy, br] of berries) {
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, br, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 247, 232, .5)';
        ctx.beginPath();
        ctx.arc(x + dx - br * 0.28, y + dy - br * 0.32, br * 0.2, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#b97a72';
      }
    } else {
      const tone = ballTones[Math.floor(rng() * ballTones.length)];
      const shade = ctx.createRadialGradient(
        x - radius * 0.32,
        y - radius * 0.36,
        radius * 0.08,
        x,
        y,
        radius * 1.15
      );
      shade.addColorStop(0, tone.hi);
      shade.addColorStop(0.46, tone.mid);
      shade.addColorStop(1, tone.low);
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.46;
      ctx.strokeStyle = 'rgba(104, 84, 57, .64)';
      ctx.lineWidth = 0.75;
      ctx.stroke();
      ctx.globalAlpha = 0.48;
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath();
      ctx.ellipse(x - radius * 0.32, y - radius * 0.34, radius * 0.22, radius * 0.14, -0.55, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}

function designToViewport(
  plan: FinaleScenePlan,
  point: Point
): Point {
  return {
    x: plan.frame.x + point.x * plan.frame.scale,
    y: plan.frame.y + point.y * plan.frame.scale
  };
}

function drawForeground(ctx: CanvasRenderingContext2D, plan: FinaleScenePlan): void {
  if (plan.compact || plan.frame.x < 120) return;
  const { width, height, frame } = plan;
  const rng = mulberry32(hashSeed(plan.seed ^ 0x5f0e57));
  const frames = [
    { x: -width * 0.015, y: height * 1.03, tx: width * 0.165, ty: height * 0.73, w: 12 },
    { x: width * 0.02, y: height * 1.06, tx: width * 0.075, ty: height * 0.67, w: 7 },
    { x: width * 1.015, y: height * 1.03, tx: width * 0.835, ty: height * 0.73, w: 12 },
    { x: width * 0.98, y: height * 1.06, tx: width * 0.925, ty: height * 0.67, w: 7 }
  ];

  for (const item of frames) {
    if (Math.abs(item.tx - width / 2) < frame.width * 0.43) continue;
    const start = { x: item.x, y: item.y };
    const tip = { x: item.tx, y: item.ty };
    const c1 = { x: item.x + (item.tx - item.x) * 0.3, y: item.y - (item.y - item.ty) * 0.22 };
    const c2 = { x: item.x + (item.tx - item.x) * 0.72, y: item.ty + (item.y - item.ty) * 0.2 };
    const points: Point[] = [];
    for (let i = 0; i <= 16; i++) points.push(cubicAt(start, c1, c2, tip, i / 16));
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      ctx.strokeStyle = 'rgba(112,132,114,.17)';
      ctx.lineWidth = 0.8 + item.w * (1 - i / 16);
      ctx.beginPath();
      ctx.moveTo(points[i].x, points[i].y);
      ctx.lineTo(points[i + 1].x, points[i + 1].y);
      ctx.stroke();
    }
    // 纸上只留很淡的枝叶影，给宽屏两翼一点纸面层次
    const fanColor = rng() > 0.45 ? 'rgba(117,137,119,.12)' : 'rgba(130,146,125,.09)';
    ctx.strokeStyle = fanColor;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const t = 0.14 + (i / 60) * 0.86;
      const at = cubicAt(start, c1, c2, tip, t);
      const tangent = cubicTangent(start, c1, c2, tip, t);
      const angle = Math.atan2(tangent.y, tangent.x);
      const side = i % 2 === 0 ? 1 : -1;
      const spread = 0.65 + rng() * 0.65;
      const len = 24 + rng() * 42;
      ctx.moveTo(at.x, at.y);
      ctx.lineTo(
        at.x + Math.cos(angle + side * spread) * len,
        at.y + Math.sin(angle + side * spread) * len
      );
    }
    ctx.stroke();
    ctx.restore();
  }
}

function drawBackdrop(ctx: CanvasRenderingContext2D, plan: FinaleScenePlan): void {
  const { width, height, frame, compact } = plan;
  const cx = frame.x + frame.width * 0.5;
  const cy = frame.y + frame.height * 0.44;
  const glow = ctx.createRadialGradient(
    cx,
    cy,
    frame.width * 0.04,
    cx,
    cy,
    Math.max(width, height) * (compact ? 0.62 : 0.58)
  );
  glow.addColorStop(0, 'rgba(222,188,128,.15)');
  glow.addColorStop(0.34, 'rgba(207,182,132,.07)');
  glow.addColorStop(0.72, 'rgba(155,164,136,.03)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  const baseY = designToViewport(plan, { x: 500, y: 1088 }).y;
  const baseGlow = ctx.createRadialGradient(
    cx,
    baseY,
    0,
    cx,
    baseY,
    Math.max(frame.width * 0.7, 180)
  );
  baseGlow.addColorStop(0, 'rgba(174,173,139,.10)');
  baseGlow.addColorStop(0.55, 'rgba(144,151,125,.05)');
  baseGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.translate(0, baseY);
  ctx.scale(1, 0.21);
  ctx.translate(0, -baseY);
  ctx.fillStyle = baseGlow;
  ctx.beginPath();
  ctx.arc(cx, baseY, Math.max(frame.width * 0.7, 180), 0, TAU);
  ctx.fill();
  ctx.restore();

}

function drawSnowDrift(ctx: CanvasRenderingContext2D): void {
  // 压在树干根部的薄雪：桌面只在视口下缘露一点，竖屏时把整棵树安放在地面上
  const snow = ctx.createLinearGradient(0, 1038, 0, 1120);
  snow.addColorStop(0, 'rgba(255,253,248,0)');
  snow.addColorStop(0.32, 'rgba(255,253,248,.56)');
  snow.addColorStop(0.68, 'rgba(255,253,248,.4)');
  snow.addColorStop(1, 'rgba(255,253,248,.12)');
  ctx.fillStyle = snow;
  ctx.beginPath();
  ctx.moveTo(-20, 1140);
  ctx.bezierCurveTo(180, 1074, 338, 1040, 500, 1043);
  ctx.bezierCurveTo(660, 1041, 824, 1074, 1020, 1140);
  ctx.closePath();
  ctx.fill();
  // 雪脊上的一线冷光，只有很淡的一层，不把树脚画成白色台座
  ctx.strokeStyle = 'rgba(121,139,120,.22)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(126, 1088);
  ctx.bezierCurveTo(270, 1050, 398, 1041, 500, 1043);
  ctx.bezierCurveTo(626, 1041, 770, 1058, 900, 1092);
  ctx.stroke();
}

function buildStaticLayer(plan: FinaleScenePlan): HTMLCanvasElement {
  const size = physicalCanvasSize(plan.width, plan.height);
  const layer = document.createElement('canvas');
  layer.width = size.width;
  layer.height = size.height;
  const ctx = layer.getContext('2d');
  if (!ctx) return layer;
  ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
  drawBackdrop(ctx, plan);
  ctx.save();
  ctx.translate(plan.frame.x, plan.frame.y);
  ctx.scale(plan.frame.scale, plan.frame.scale);
  drawTree(ctx, plan);
  drawTreeTrinkets(ctx, plan);
  drawSnowDrift(ctx);
  ctx.restore();
  drawForeground(ctx, plan);
  // 给树下缘轻轻融进纸色，别在底边留下一条生硬的切线
  const foot = ctx.createLinearGradient(0, plan.height * 0.82, 0, plan.height);
  foot.addColorStop(0, 'rgba(247,244,238,0)');
  foot.addColorStop(1, 'rgba(247,244,238,.16)');
  ctx.fillStyle = foot;
  ctx.fillRect(0, plan.height * 0.82, plan.width, plan.height * 0.18);
  return layer;
}

function makeGlowSprite(
  center: string,
  mid: string
): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = 128;
  sprite.height = 128;
  const ctx = sprite.getContext('2d');
  if (!ctx) return sprite;
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, center);
  gradient.addColorStop(0.18, mid);
  gradient.addColorStop(0.48, mid.replace(/[\d.]+\)$/, '0.11)'));
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return sprite;
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  plan: FinaleScenePlan,
  time: number,
  entryElapsed: number,
  reduced: boolean,
  offsetX: number,
  offsetY: number,
  halo: HTMLCanvasElement
): void {
  const starT = reduced ? 1 : smoothstep((entryElapsed - 0.06) / 0.58);
  if (starT <= 0) return;
  const pulse = reduced ? 0 : Math.sin(time * 1.12);
  const x = plan.star.x + offsetX * 1.15;
  const y = plan.star.y + offsetY * 1.15;
  const r = plan.star.radius;

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  const haloRadius = r * (4.2 + pulse * 0.16);
  ctx.globalAlpha = starT * (0.74 + pulse * 0.07);
  ctx.drawImage(halo, x - haloRadius, y - haloRadius, haloRadius * 2, haloRadius * 2);
  // 四束很淡的星芒，只比星体长一点，不抢过树冠
  ctx.translate(x, y);
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((Math.PI / 4) * i + 0.06);
    const half = r * (i % 2 === 0 ? 3.7 : 2.65);
    const ray = ctx.createLinearGradient(-half, 0, half, 0);
    ray.addColorStop(0, 'rgba(190,154,95,0)');
    ray.addColorStop(0.43, 'rgba(190,154,95,.05)');
    ray.addColorStop(0.5, 'rgba(189,148,85,.38)');
    ray.addColorStop(0.57, 'rgba(190,154,95,.05)');
    ray.addColorStop(1, 'rgba(190,154,95,0)');
    ctx.fillStyle = ray;
    ctx.globalAlpha = starT * (0.72 + pulse * 0.1);
    ctx.fillRect(-half, -1.1, half * 2, 2.2);
    ctx.restore();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);
  const breathe = reduced ? 1 : 1 + pulse * 0.028;
  ctx.scale(breathe, breathe);
  const outer = FINALE_STAR.radius;
  const inner = outer * 0.43;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const body = ctx.createRadialGradient(-outer * 0.2, -outer * 0.28, 1, 0, 0, outer * 1.1);
  body.addColorStop(0, '#fff9eb');
  body.addColorStop(0.44, '#f5dfae');
  body.addColorStop(1, '#cfa05c');
  ctx.globalAlpha = starT;
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = 'rgba(148,110,63,.66)';
  ctx.stroke();
  // 星光核：让大星不是一块平涂的黄，而是中间更亮、边缘稍沉
  ctx.scale(0.59, 0.59);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = Math.cos(angle) * radius;
    const py = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const core = ctx.createRadialGradient(0, -outer * 0.1, 0, 0, 0, outer);
  core.addColorStop(0, 'rgba(255,254,247,.8)');
  core.addColorStop(1, 'rgba(255,244,215,0)');
  ctx.fillStyle = core;
  ctx.fill();
  ctx.restore();
}

function createSnow(plan: FinaleScenePlan): Snowflake[] {
  const rng = mulberry32(hashSeed(plan.seed ^ 0x0f1a2e));
  const ratio = Math.sqrt((plan.width * plan.height) / (1440 * 900));
  const farCount = clamp(Math.round((plan.compact ? 20 : 50) * ratio), 14, 76);
  const flakes: Snowflake[] = [];
  for (let i = 0; i < farCount; i++) {
    flakes.push({
      x: rng() * plan.width,
      y: rng() * plan.height,
      size: 0.65 + rng() * 1.45,
      speed: 7 + rng() * 17,
      sway: 8 + rng() * 25,
      swaySpeed: 0.13 + rng() * 0.24,
      phase: rng() * TAU,
      alpha: 0.12 + rng() * 0.26
    });
  }
  const nearCount = clamp(Math.round((plan.compact ? 5 : 12) * ratio), 4, 20);
  for (let i = 0; i < nearCount; i++) {
    flakes.push({
      x: rng() * plan.width,
      y: rng() * plan.height,
      size: 1.4 + rng() * 2.1,
      speed: 22 + rng() * 30,
      sway: 16 + rng() * 34,
      swaySpeed: 0.22 + rng() * 0.3,
      phase: rng() * TAU,
      alpha: 0.08 + rng() * 0.17
    });
  }
  return flakes;
}

function createMotes(plan: FinaleScenePlan): Mote[] {
  const rng = mulberry32(hashSeed(plan.seed ^ 0x3a19c7));
  const count = plan.compact ? 10 : 26;
  return Array.from({ length: count }, () => ({
    x: plan.frame.x + (0.06 + rng() * 0.88) * plan.frame.width,
    y: plan.frame.y + (0.08 + rng() * 0.86) * plan.frame.height,
    size: 0.7 + rng() * 1.45,
    speed: 3.5 + rng() * 8,
    sway: 8 + rng() * 22,
    swaySpeed: 0.18 + rng() * 0.34,
    phase: rng() * TAU,
    alpha: 0.05 + rng() * 0.16
  }));
}

function pickAmbientPoint(
  rng: () => number,
  plan: FinaleScenePlan,
  peripheryOnly: boolean
): Point {
  const { width, height, frame, compact } = plan;
  for (let attempt = 0; attempt < 18; attempt++) {
    let x = rng() * width;
    const y = rng() * height;
    if (peripheryOnly && !compact) {
      const leftMargin = frame.x;
      const rightMargin = width - frame.x - frame.width;
      const pick = rng();
      if (pick < 0.46 && leftMargin > 60) {
        x = 18 + rng() * Math.max(20, leftMargin - 32);
      } else if (pick < 0.92 && rightMargin > 60) {
        x = width - rightMargin + 14 + rng() * Math.max(20, rightMargin - 32);
      }
    }
    if (!compact) {
      const underTitle = x < Math.min(430, width * 0.34) && y < Math.max(185, height * 0.22);
      const underBack = x > width - Math.max(190, width * 0.15) && y < 105;
      const underActions =
        y > height * 0.86 && (x < width * 0.25 || x > width * 0.72);
      if (underTitle || underBack || underActions) continue;
    } else if (y < 104 || (y > height * 0.75 && (x < 72 || x > width - 72))) {
      continue;
    }
    return { x, y };
  }
  return { x: width * 0.5, y: height * 0.5 };
}

function createSparkles(plan: FinaleScenePlan): Sparkle[] {
  const rng = mulberry32(hashSeed(plan.seed ^ 0x5fa2c1e7));
  const count = plan.compact ? 10 : 26;
  return Array.from({ length: count }, () => {
    const point = pickAmbientPoint(rng, plan, rng() < 0.7);
    return {
      x: point.x,
      y: point.y,
      size: (plan.compact ? 2.6 : 3.2) + rng() * (plan.compact ? 3.6 : 5.4),
      rise: 1.1 + rng() * 3.5,
      sway: 6 + rng() * 18,
      swaySpeed: 0.16 + rng() * 0.34,
      phase: rng() * TAU,
      twinkleSpeed: 0.55 + rng() * 1.2,
      rotation: (rng() - 0.5) * 0.65,
      tone: Math.floor(rng() * SPARKLE_TONES.length)
    };
  });
}

function createPaperSnowflakes(plan: FinaleScenePlan): PaperSnowflake[] {
  const rng = mulberry32(hashSeed(plan.seed ^ 0x7c2df10b));
  const count = plan.compact ? 5 : 14;
  return Array.from({ length: count }, () => {
    const point = pickAmbientPoint(rng, plan, rng() < 0.74);
    return {
      x: point.x,
      y: point.y,
      size: (plan.compact ? 5.4 : 8) + rng() * (plan.compact ? 5.4 : 11.5),
      fall: 3 + rng() * 6.5,
      sway: 11 + rng() * 24,
      swaySpeed: 0.12 + rng() * 0.24,
      phase: rng() * TAU,
      rotation: rng() * TAU,
      spin: (rng() - 0.5) * 0.22,
      alpha: 0.12 + rng() * 0.14,
      tone: rng() < 0.56 ? 0 : 1
    };
  });
}

function createBokeh(plan: FinaleScenePlan): BokehLight[] {
  const rng = mulberry32(hashSeed(plan.seed ^ 0x1f0b0ce7));
  const count = plan.compact ? 5 : 13;
  return Array.from({ length: count }, () => {
    const point = pickAmbientPoint(rng, plan, true);
    return {
      x: point.x,
      y: point.y,
      radius: (plan.compact ? 15 : 24) + rng() * (plan.compact ? 18 : 42),
      rise: 2 + rng() * 5,
      sway: 8 + rng() * 24,
      swaySpeed: 0.1 + rng() * 0.2,
      phase: rng() * TAU,
      alpha: 0.045 + rng() * 0.075,
      tone: rng() < 0.64 ? 0 : 1
    };
  });
}

function wrap(value: number, cycle: number): number {
  return ((value % cycle) + cycle) % cycle;
}

function drawSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rotation: number,
  color: string,
  alpha: number
): void {
  if (alpha <= 0.004) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.quadraticCurveTo(size * 0.14, -size * 0.14, size, 0);
  ctx.quadraticCurveTo(size * 0.14, size * 0.14, 0, size);
  ctx.quadraticCurveTo(-size * 0.14, size * 0.14, -size, 0);
  ctx.quadraticCurveTo(-size * 0.14, -size * 0.14, 0, -size);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.17, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawPaperSnowflake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rotation: number,
  color: string,
  alpha: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.85;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let arm = 0; arm < 6; arm++) {
    ctx.save();
    ctx.rotate((arm * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -size);
    ctx.moveTo(0, -size * 0.46);
    ctx.lineTo(size * 0.25, -size * 0.74);
    ctx.moveTo(0, -size * 0.46);
    ctx.lineTo(-size * 0.25, -size * 0.74);
    ctx.moveTo(0, -size * 0.75);
    ctx.lineTo(size * 0.16, -size * 0.93);
    ctx.moveTo(0, -size * 0.75);
    ctx.lineTo(-size * 0.16, -size * 0.93);
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.13, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

/** 创建画笔并把离屏静态树铺好。没有 2D 上下文时返回 null，由组件显示兜底。 */
export function createFinalePainter(
  canvas: HTMLCanvasElement,
  plan: FinaleScenePlan
): FinalePainter | null {
  const context = canvas.getContext('2d');
  if (!context) return null;
  const size = physicalCanvasSize(plan.width, plan.height);
  canvas.width = size.width;
  canvas.height = size.height;
  const staticLayer = buildStaticLayer(plan);
  const flakes = createSnow(plan);
  const motes = createMotes(plan);
  const sparkles = createSparkles(plan);
  const paperSnowflakes = createPaperSnowflakes(plan);
  const bokeh = createBokeh(plan);
  const glowSprites = new Map<FinaleLightTone, HTMLCanvasElement>();
  for (const tone of Object.keys(BULB_GLOWS) as FinaleLightTone[]) {
    glowSprites.set(tone, makeGlowSprite(BULB_GLOWS[tone][0], BULB_GLOWS[tone][1]));
  }
  const starHalo = makeGlowSprite('rgba(246,214,151,.94)', 'rgba(220,173,99,.36)');
  const sageHalo = makeGlowSprite('rgba(212,221,204,.72)', 'rgba(168,187,167,.2)');
  let parallaxX = 0;
  let parallaxY = 0;
  let hasDrawn = false;

  function drawSprite(
    ctx: CanvasRenderingContext2D,
    sprite: HTMLCanvasElement,
    x: number,
    y: number,
    radius: number,
    alpha: number
  ): void {
    if (alpha <= 0.002) return;
    const previous = ctx.globalAlpha;
    ctx.globalAlpha = previous * alpha;
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalAlpha = previous;
  }

  return {
    draw(time, options) {
      const { reduced, pointerX, pointerY, entryElapsed } = options;
      const targetX = reduced ? 0 : pointerX;
      const targetY = reduced ? 0 : pointerY;
      if (!hasDrawn) {
        parallaxX = targetX;
        parallaxY = targetY;
        hasDrawn = true;
      } else {
        parallaxX += (targetX - parallaxX) * 0.045;
        parallaxY += (targetY - parallaxY) * 0.045;
      }
      const shiftX = parallaxX * (plan.compact ? 2.2 : 4.6);
      const shiftY = parallaxY * (plan.compact ? 1.4 : 2.8);

      const ctx = context;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      ctx.drawImage(staticLayer, shiftX, shiftY, plan.width, plan.height);

      const { width, height, frame, compact } = plan;
      const wind = 4 + Math.sin(time * 0.08) * 3;

      // 远雪和薄尘：慢、暗、只在画面上留一点空气
      ctx.save();
      ctx.translate(-shiftX * 0.42, -shiftY * 0.42);
      ctx.fillStyle = '#b3a58f';
      for (let i = 0; i < flakes.length; i++) {
        const flake = flakes[i];
        if (i >= clamp(Math.round(flakes.length * 0.78), 12, 80)) break;
        const cycleX = width + 72;
        const cycleY = height + 64;
        const x = wrap(flake.x + Math.sin(time * flake.swaySpeed + flake.phase) * flake.sway + time * wind, cycleX) - 36;
        const y = wrap(flake.y + time * flake.speed, cycleY) - 32;
        ctx.globalAlpha = flake.alpha * (0.76 + 0.24 * Math.sin(time * flake.swaySpeed * 1.6 + flake.phase));
        ctx.beginPath();
        ctx.arc(x, y, flake.size, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // 背景里慢慢上浮的纸色光斑和线描雪片，只留在空气里，不抢树
      ctx.save();
      ctx.translate(-shiftX * 0.2, -shiftY * 0.2);
      for (const glow of bokeh) {
        const x = wrap(glow.x + Math.sin(time * glow.swaySpeed + glow.phase) * glow.sway, width + 180) - 90;
        const y = wrap(glow.y - time * glow.rise, height + 180) - 90;
        const alpha = glow.alpha * (0.74 + 0.26 * Math.sin(time * glow.swaySpeed * 0.7 + glow.phase));
        drawSprite(ctx, glow.tone === 0 ? starHalo : sageHalo, x, y, glow.radius, alpha);
      }
      ctx.restore();

      ctx.save();
      ctx.translate(-shiftX * 0.34, -shiftY * 0.34);
      for (const flake of paperSnowflakes) {
        const x = wrap(flake.x + Math.sin(time * flake.swaySpeed + flake.phase) * flake.sway + time * wind * 0.45, width + 80) - 40;
        const y = wrap(flake.y + time * flake.fall, height + 80) - 40;
        const alpha = flake.alpha * (0.8 + 0.2 * Math.sin(time * flake.swaySpeed + flake.phase));
        drawPaperSnowflake(ctx, x, y, flake.size, flake.rotation + time * flake.spin, FLAKE_TONES[flake.tone], alpha);
      }
      ctx.restore();

      ctx.save();
      ctx.translate(-shiftX * 0.28, -shiftY * 0.28);
      for (const mote of motes) {
        const cycleX = width + 70;
        const cycleY = height + 60;
        const x = wrap(mote.x + Math.sin(time * mote.swaySpeed + mote.phase) * mote.sway, cycleX) - 35;
        const y = wrap(mote.y - time * mote.speed, cycleY) - 30;
        const alpha = mote.alpha * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(time * mote.swaySpeed + mote.phase)));
        drawSprite(ctx, starHalo, x, y, mote.size * 9, alpha);
      }
      ctx.restore();

      ctx.save();
      ctx.translate(-shiftX * 0.5, -shiftY * 0.5);
      for (const sparkle of sparkles) {
        const x = wrap(sparkle.x + Math.sin(time * sparkle.swaySpeed + sparkle.phase) * sparkle.sway + time * 1.7, width + 40) - 20;
        const y = wrap(sparkle.y - time * sparkle.rise, height + 40) - 20;
        const pulse = 0.5 + 0.5 * Math.sin(time * sparkle.twinkleSpeed + sparkle.phase);
        const size = sparkle.size * (0.66 + 0.34 * pulse);
        drawSparkle(
          ctx,
          x,
          y,
          size,
          sparkle.rotation + time * 0.055,
          SPARKLE_TONES[sparkle.tone],
          0.1 + pulse * pulse * 0.72
        );
      }
      ctx.restore();

      // 暖灯沿枝条从下向上亮起；此后只有部分灯轻轻呼吸
      ctx.save();
      for (const light of plan.lights) {
        const progress = clamp((light.y - FINALE_TREE.topY) / (FINALE_TREE.bottomY - FINALE_TREE.topY), 0, 1);
        const start = 0.42 + (1 - progress) * 0.92;
        const entry = reduced ? 1 : smoothstep((entryElapsed - start) / 0.34);
        if (entry <= 0) continue;
        const x = frame.x + light.x * frame.scale + shiftX * 1.12;
        const y = frame.y + light.y * frame.scale + shiftY * 1.12;
        const wave = Math.sin(time * light.speed + light.phase);
        const level = entry * (1 - light.twinkle * 0.28 + light.twinkle * 0.28 * wave);
        const sprite = glowSprites.get(light.tone);
        if (sprite) {
          const radius = light.size * frame.scale * (compact ? 9.2 : 10.2) * (0.94 + level * 0.08);
          drawSprite(ctx, sprite, x, y, radius, 0.76 * level);
        }
      }
      ctx.restore();

      // 灯芯不叠加发光，保证小灯点仍是清楚的暖白色
      ctx.save();
      for (const light of plan.lights) {
        const progress = clamp((light.y - FINALE_TREE.topY) / (FINALE_TREE.bottomY - FINALE_TREE.topY), 0, 1);
        const start = 0.42 + (1 - progress) * 0.92;
        const entry = reduced ? 1 : smoothstep((entryElapsed - start) / 0.34);
        if (entry <= 0) continue;
        const x = frame.x + light.x * frame.scale + shiftX * 1.12;
        const y = frame.y + light.y * frame.scale + shiftY * 1.12;
        const wave = Math.sin(time * light.speed + light.phase);
        ctx.globalAlpha = entry * (0.72 + 0.28 * (1 - light.twinkle * 0.5 + light.twinkle * 0.5 * wave));
        ctx.fillStyle = BULB_COLORS[light.tone];
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1.2, light.size * frame.scale * 1.14), 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // 每隔几盏灯在呼吸最亮时闪一下小小的十字星，不额外加一层炫光
      ctx.save();
      for (let i = 1; i < plan.lights.length; i += 5) {
        const light = plan.lights[i];
        const progress = clamp((light.y - FINALE_TREE.topY) / (FINALE_TREE.bottomY - FINALE_TREE.topY), 0, 1);
        const start = 0.42 + (1 - progress) * 0.92;
        const entry = reduced ? 1 : smoothstep((entryElapsed - start) / 0.34);
        if (entry <= 0) continue;
        const wave = Math.sin(time * light.speed + light.phase);
        if (wave <= 0.56) continue;
        const strength = (wave - 0.56) / 0.44;
        const x = frame.x + light.x * frame.scale + shiftX * 1.12;
        const y = frame.y + light.y * frame.scale + shiftY * 1.12;
        drawSparkle(
          ctx,
          x,
          y,
          Math.max(2.4, light.size * frame.scale * (1.5 + strength * 1.8)) * (0.72 + strength * 0.28),
          Math.PI * 0.02,
          '#c9a56b',
          entry * strength * 0.8
        );
      }
      ctx.restore();

      drawStar(ctx, plan, time, entryElapsed, reduced, shiftX, shiftY, starHalo);

      // 近处稍大的雪片压在最前，略带视差
      ctx.save();
      ctx.translate(-shiftX * 0.82, -shiftY * 0.82);
      ctx.fillStyle = '#a39783';
      const nearStart = clamp(Math.round(flakes.length * 0.78), 12, 80);
      for (let i = nearStart; i < flakes.length; i++) {
        const flake = flakes[i];
        const cycleX = width + 120;
        const cycleY = height + 80;
        const x = wrap(flake.x + Math.sin(time * flake.swaySpeed + flake.phase) * flake.sway + time * wind * 1.65, cycleX) - 60;
        const y = wrap(flake.y + time * flake.speed, cycleY) - 40;
        ctx.globalAlpha = flake.alpha * (0.82 + 0.18 * Math.sin(time * flake.swaySpeed + flake.phase));
        ctx.beginPath();
        ctx.arc(x, y, flake.size, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  };
}
