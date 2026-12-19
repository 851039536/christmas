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
    'rgba(13,35,28,.92)',
    'rgba(17,42,33,.9)',
    'rgba(21,49,38,.86)',
    'rgba(26,56,43,.78)'
  ],
  mid: [
    'rgba(27,59,46,.95)',
    'rgba(32,69,53,.95)',
    'rgba(38,79,60,.93)',
    'rgba(45,89,67,.9)',
    'rgba(54,99,75,.8)'
  ],
  front: [
    'rgba(44,83,64,.94)',
    'rgba(52,96,74,.94)',
    'rgba(63,110,85,.9)',
    'rgba(76,125,97,.84)',
    'rgba(102,147,114,.68)'
  ]
} as const;

const RIM_LIGHTS = [
  'rgba(166,151,99,.48)',
  'rgba(198,173,113,.34)',
  'rgba(224,209,160,.25)',
  'rgba(205,211,188,.3)'
] as const;

const BULB_COLORS: Record<FinaleLightTone, string> = {
  amber: '#ffe2a7',
  gold: '#ffd27f',
  ivory: '#fff5de',
  rose: '#ffc9ae'
};

const BULB_GLOWS: Record<FinaleLightTone, readonly [string, string]> = {
  amber: ['rgba(255,224,160,1)', 'rgba(244,171,82,.36)'],
  gold: ['rgba(255,214,134,1)', 'rgba(236,158,65,.38)'],
  ivory: ['rgba(255,247,224,1)', 'rgba(244,206,143,.3)'],
  rose: ['rgba(255,212,184,1)', 'rgba(222,139,105,.32)']
};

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
      ? ['#10231b', '#14271e', '#182b21']
      : bough.layer === 1
        ? ['#382b1e', '#393427', '#2c3d2d']
        : ['#2c3022', '#2d402d', '#28503a'];
  const baseWidth =
    bough.layer === 0 ? 2.1 : bough.layer === 1 ? 4.8 + bough.tierT * 2.6 : 2.7 + bough.tierT;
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
    ctx.strokeStyle = bough.layer === 1 ? '#2b3b2a' : '#304b36';
    ctx.lineWidth = 1.1;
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
  gradient.addColorStop(0, '#15140e');
  gradient.addColorStop(0.46, '#292118');
  gradient.addColorStop(0.72, '#413123');
  gradient.addColorStop(1, '#211a13');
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
  ctx.strokeStyle = 'rgba(9,12,9,.34)';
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
  ctx.strokeStyle = 'rgba(206,166,106,.13)';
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
      ctx.strokeStyle = 'rgba(4,13,10,.7)';
      ctx.lineWidth = 0.8 + item.w * (1 - i / 16);
      ctx.beginPath();
      ctx.moveTo(points[i].x, points[i].y);
      ctx.lineTo(points[i + 1].x, points[i + 1].y);
      ctx.stroke();
    }
    // 逆光里只留下很低的针叶弧线，给宽屏两翼一个前景
    const fanColor = rng() > 0.45 ? 'rgba(5,16,12,.63)' : 'rgba(9,24,18,.5)';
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
  glow.addColorStop(0, 'rgba(213,165,99,.15)');
  glow.addColorStop(0.34, 'rgba(157,133,85,.075)');
  glow.addColorStop(0.72, 'rgba(70,99,78,.03)');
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
  baseGlow.addColorStop(0, 'rgba(202,197,168,.105)');
  baseGlow.addColorStop(0.55, 'rgba(121,143,120,.045)');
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
  snow.addColorStop(0, 'rgba(209,215,196,0)');
  snow.addColorStop(0.32, 'rgba(209,215,196,.105)');
  snow.addColorStop(0.68, 'rgba(195,204,187,.075)');
  snow.addColorStop(1, 'rgba(186,197,183,.025)');
  ctx.fillStyle = snow;
  ctx.beginPath();
  ctx.moveTo(-20, 1140);
  ctx.bezierCurveTo(180, 1074, 338, 1040, 500, 1043);
  ctx.bezierCurveTo(660, 1041, 824, 1074, 1020, 1140);
  ctx.closePath();
  ctx.fill();
  // 雪脊上的一线冷光，只有很淡的一层，不把树脚画成白色台座
  ctx.strokeStyle = 'rgba(220,225,208,.09)';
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
  drawSnowDrift(ctx);
  ctx.restore();
  drawForeground(ctx, plan);
  // 给树下缘压一层很轻的暗雾，让最底部枝叶融进夜色
  const foot = ctx.createLinearGradient(0, plan.height * 0.82, 0, plan.height);
  foot.addColorStop(0, 'rgba(4,12,9,0)');
  foot.addColorStop(1, 'rgba(4,12,9,.25)');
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
  ctx.globalCompositeOperation = 'lighter';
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
    ray.addColorStop(0, 'rgba(255,221,157,0)');
    ray.addColorStop(0.43, 'rgba(255,221,157,.05)');
    ray.addColorStop(0.5, 'rgba(255,235,192,.34)');
    ray.addColorStop(0.57, 'rgba(255,221,157,.05)');
    ray.addColorStop(1, 'rgba(255,221,157,0)');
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
  body.addColorStop(0, '#fff9e8');
  body.addColorStop(0.42, '#ffe2a0');
  body.addColorStop(1, '#d89f49');
  ctx.globalAlpha = starT;
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = 'rgba(255,242,207,.7)';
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
  core.addColorStop(0, 'rgba(255,253,239,.86)');
  core.addColorStop(1, 'rgba(255,237,187,0)');
  ctx.fillStyle = core;
  ctx.fill();
  ctx.restore();
}

function createSnow(plan: FinaleScenePlan): Snowflake[] {
  const rng = mulberry32(hashSeed(plan.seed ^ 0x0f1a2e));
  const ratio = Math.sqrt((plan.width * plan.height) / (1440 * 900));
  const farCount = clamp(Math.round((plan.compact ? 23 : 56) * ratio), 14, 88);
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
      alpha: 0.16 + rng() * 0.34
    });
  }
  const nearCount = clamp(Math.round((plan.compact ? 5 : 12) * ratio), 4, 22);
  for (let i = 0; i < nearCount; i++) {
    flakes.push({
      x: rng() * plan.width,
      y: rng() * plan.height,
      size: 1.4 + rng() * 2.1,
      speed: 22 + rng() * 30,
      sway: 16 + rng() * 34,
      swaySpeed: 0.22 + rng() * 0.3,
      phase: rng() * TAU,
      alpha: 0.12 + rng() * 0.25
    });
  }
  return flakes;
}

function createMotes(plan: FinaleScenePlan): Mote[] {
  const rng = mulberry32(hashSeed(plan.seed ^ 0x3a19c7));
  const count = plan.compact ? 10 : 24;
  return Array.from({ length: count }, () => ({
    x: plan.frame.x + (0.06 + rng() * 0.88) * plan.frame.width,
    y: plan.frame.y + (0.08 + rng() * 0.86) * plan.frame.height,
    size: 0.7 + rng() * 1.45,
    speed: 3.5 + rng() * 8,
    sway: 8 + rng() * 22,
    swaySpeed: 0.18 + rng() * 0.34,
    phase: rng() * TAU,
    alpha: 0.06 + rng() * 0.18
  }));
}

function wrap(value: number, cycle: number): number {
  return ((value % cycle) + cycle) % cycle;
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
  const glowSprites = new Map<FinaleLightTone, HTMLCanvasElement>();
  for (const tone of Object.keys(BULB_GLOWS) as FinaleLightTone[]) {
    glowSprites.set(tone, makeGlowSprite(BULB_GLOWS[tone][0], BULB_GLOWS[tone][1]));
  }
  const starHalo = makeGlowSprite('rgba(255,236,190,.96)', 'rgba(238,189,107,.44)');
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
      ctx.fillStyle = '#ecE8d4';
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

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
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

      // 暖灯沿枝条从下向上亮起；此后只有部分灯轻轻呼吸
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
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
          const radius = light.size * frame.scale * (compact ? 8.6 : 9.4) * (0.94 + level * 0.08);
          drawSprite(ctx, sprite, x, y, radius, 0.68 * level);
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
        ctx.arc(x, y, Math.max(1.15, light.size * frame.scale * 1.05), 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      drawStar(ctx, plan, time, entryElapsed, reduced, shiftX, shiftY, starHalo);

      // 近处稍大的雪片压在最前，略带视差
      ctx.save();
      ctx.translate(-shiftX * 0.82, -shiftY * 0.82);
      ctx.fillStyle = '#f0ecde';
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
