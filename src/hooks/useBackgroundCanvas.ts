import { useCallback, useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { SEASONS, TIMELINE } from '../config';
import {
  ACCENT_SALT,
  SEASON_SALT,
  backgroundRecipe,
  createSnowParticles,
  pickAccent
} from '../lib/background';
import { clamp } from '../lib/math';
import { hashSeed, mulberry32 } from '../lib/random';
import type {
  AccentDeco,
  AccentKind,
  AuroraBand,
  Bokeh,
  Deco,
  Dust,
  Meteor,
  Particle,
  ParticleKind,
  Point,
  Season,
  Star,
  CanvasTheme,
  WindRibbon
} from '../types';

export interface BackgroundApi {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  resize: () => void;
  measure: () => void;
  reset: () => void;
}

interface Options {
  prefersReduced: boolean;
  sceneRef: RefObject<SVGSVGElement | null>;
  season: Season;
  seed: number;
  /** 节日当天的点缀形态，覆盖每日随机结果 */
  holidayAccent?: AccentKind | undefined;
}

const TAU = Math.PI * 2;
/** 循环内回绕位置的独立盐 */
const WRAP_SALT = 0x2545f491;
const smooth = (t: number): number => t * t * (3 - 2 * t);

function drawSparkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string
): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x, y + r);
  ctx.moveTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.9;
  ctx.stroke();
}

function strokePolyline(
  ctx: CanvasRenderingContext2D,
  pts: Point[],
  progress: number,
  style: string,
  width: number
): void {
  if (progress <= 0 || pts.length < 2) return;
  const n = Math.max(1, Math.floor(progress * (pts.length - 1)));
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i <= n; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** 点缀层：按当日形态生成图元。使用独立随机流，不影响季节粒子的排列 */
function buildAccent(
  kind: AccentKind,
  rng: () => number,
  W: number,
  H: number,
  density: number,
  speed: number
): AccentDeco {
  const accent: AccentDeco = { aurora: [], meteors: [], bokeh: [], wind: [] };

  if (kind === 'aurora') {
    for (let i = 0; i < 3; i++) {
      accent.aurora.push({
        y: H * (0.1 + i * 0.09 + rng() * 0.04),
        amp: 12 + rng() * 18,
        th: 18 + rng() * 26,
        ph: rng() * TAU,
        speed: (0.2 + rng() * 0.16) * speed
      });
    }
    return accent;
  }

  if (kind === 'meteors') {
    const count = Math.round(clamp(W / 520, 2, 3));
    for (let i = 0; i < count; i++) {
      accent.meteors.push({
        x: W * (0.4 + rng() * 0.55),
        y: -H * 0.08,
        vx: -(150 + rng() * 130) * speed,
        vy: (190 + rng() * 130) * speed,
        len: 90 + rng() * 80,
        wait: 0.4 + i * 1.4 + rng() * 0.8
      });
    }
    return accent;
  }

  if (kind === 'bokeh') {
    const count = Math.round(clamp(W / 110, 8, 14) * density);
    for (let i = 0; i < count; i++) {
      accent.bokeh.push({
        x: rng() * W,
        y: rng() * H,
        r: 10 + rng() * 24,
        vx: (rng() - 0.5) * 6 * speed,
        vy: -(4 + rng() * 8) * speed,
        a: 0.1 + rng() * 0.16,
        ph: rng() * TAU
      });
    }
    return accent;
  }

  if (kind === 'wind') {
    for (let i = 0; i < 3; i++) {
      accent.wind.push({
        y: H * (0.18 + i * 0.16 + rng() * 0.05),
        amp: 10 + rng() * 14,
        ph: rng() * TAU,
        speed: (0.32 + rng() * 0.18) * speed,
        width: 8 + rng() * 10
      });
    }
  }
  return accent;
}

/** 极光：三层错位正弦描边叠出柔光带，不用 shadowBlur */
function drawAurora(
  ctx: CanvasRenderingContext2D,
  band: AuroraBand,
  W: number,
  elapsed: number,
  color: string,
  alpha: number
): void {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    ctx.globalAlpha = alpha * (0.1 - k * 0.025);
    ctx.lineWidth = band.th * (1 - k * 0.24);
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      const y = band.y + Math.sin(u * 4.2 + band.ph + elapsed * band.speed + k * 0.9) * band.amp;
      if (i === 0) ctx.moveTo(u * W, y);
      else ctx.lineTo(u * W, y);
    }
    ctx.stroke();
  }
}

/** 风带：两条低透明度长正弦线横扫，相位缓慢推进 */
function drawWind(
  ctx: CanvasRenderingContext2D,
  ribbon: WindRibbon,
  W: number,
  elapsed: number,
  color: string,
  alpha: number
): void {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let k = 0; k < 2; k++) {
    ctx.globalAlpha = alpha * (0.11 - k * 0.03);
    ctx.lineWidth = ribbon.width * (1 - k * 0.35);
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const y =
        ribbon.y +
        Math.sin(u * 3.2 + ribbon.ph + elapsed * ribbon.speed + k * 0.7) * ribbon.amp +
        k * ribbon.width * 0.9;
      if (i === 0) ctx.moveTo(u * W, y);
      else ctx.lineTo(u * W, y);
    }
    ctx.stroke();
  }
}

/** 流星：三段递减的短线模拟尾迹，避免每帧新建渐变对象 */
function drawMeteor(
  ctx: CanvasRenderingContext2D,
  m: Meteor,
  color: string,
  alpha: number
): void {
  const mag = Math.hypot(m.vx, m.vy) || 1;
  const ux = m.vx / mag;
  const uy = m.vy / mag;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const seg = m.len * (1 - k * 0.3);
    ctx.globalAlpha = alpha * (0.62 - k * 0.16);
    ctx.lineWidth = 1.9 - k * 0.5;
    ctx.beginPath();
    ctx.moveTo(m.x, m.y);
    ctx.lineTo(m.x - ux * seg, m.y - uy * seg);
    ctx.stroke();
  }
  ctx.globalAlpha = alpha * 0.9;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(m.x, m.y, 1.4, 0, TAU);
  ctx.fill();
}

/** 光斑：大圈 + 亮核两次 arc，和萤火同构，成本低 */
function drawBokeh(
  ctx: CanvasRenderingContext2D,
  b: Bokeh,
  color: string,
  alpha: number
): void {
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha * b.a * 0.5;
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.r, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = alpha * b.a * 0.85;
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.r * 0.45, 0, TAU);
  ctx.fill();
}

function particleRadius(kind: ParticleKind, rng: () => number): number {
  if (kind === 'snow') return 3.5 + rng() * 3.5;
  if (kind === 'leaf') return 4 + rng() * 4;
  if (kind === 'petal') return 3 + rng() * 3;
  return 1.4 + rng() * 2.2;
}

function particleCount(kind: ParticleKind, W: number): number {
  if (kind === 'snow') return Math.round(clamp(W / 190, 4, 10));
  if (kind === 'firefly') return Math.round(clamp(W / 140, 10, 28));
  if (kind === 'leaf') return Math.round(clamp(W / 160, 8, 24));
  return Math.round(clamp(W / 150, 10, 26));
}

/** 雪花主臂上的一个分叉：从 (bx, by) 沿主臂方向前伸 fx/fy，再向两侧各偏 sx/sy */
function snowFork(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  fx: number,
  fy: number,
  sx: number,
  sy: number
): void {
  ctx.moveTo(bx, by);
  ctx.lineTo(bx + fx + sx, by + fy + sy);
  ctx.moveTo(bx, by);
  ctx.lineTo(bx + fx - sx, by + fy - sy);
}

function drawParticle(
  ctx: CanvasRenderingContext2D,
  p: Particle,
  alpha: number,
  theme: CanvasTheme,
  elapsed: number
): void {
  ctx.globalAlpha = alpha;
  if (p.kind === 'snow') {
    // 远层：暖茶灰小圆点，和微尘一起铺出"远处细雪"的空气感
    if (p.layer === 0) {
      ctx.fillStyle = theme.dust;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fill();
      return;
    }
    // 中 / 近层：六出雪花，每条主臂在 55% 半径处长出一对短分叉；近层再加一对小分叉与中心点
    const near = p.layer === 2;
    const r = p.r;
    ctx.strokeStyle = p.tone === 1 ? (theme.particleAlt ?? theme.particle) : theme.particle;
    ctx.lineWidth = near ? 0.95 : 0.75;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let arm = 0; arm < 6; arm++) {
      const ang = p.rot + (arm * Math.PI) / 3;
      const ux = Math.cos(ang);
      const uy = Math.sin(ang);
      const nx = -uy;
      const ny = ux;
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + ux * r, p.y + uy * r);
      if (near) {
        const b1x = p.x + ux * r * 0.46;
        const b1y = p.y + uy * r * 0.46;
        const l1 = r * 0.3;
        snowFork(ctx, b1x, b1y, ux * l1 * 0.78, uy * l1 * 0.78, nx * l1 * 0.62, ny * l1 * 0.62);
        const b2x = p.x + ux * r * 0.76;
        const b2y = p.y + uy * r * 0.76;
        const l2 = r * 0.2;
        snowFork(ctx, b2x, b2y, ux * l2 * 0.78, uy * l2 * 0.78, nx * l2 * 0.62, ny * l2 * 0.62);
      } else {
        const bx = p.x + ux * r * 0.56;
        const by = p.y + uy * r * 0.56;
        const len = r * 0.34;
        snowFork(ctx, bx, by, ux * len * 0.78, uy * len * 0.78, nx * len * 0.62, ny * len * 0.62);
      }
    }
    ctx.stroke();
    if (near) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.6, r * 0.13), 0, TAU);
      ctx.stroke();
    }
    return;
  }

  if (p.kind === 'firefly') {
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.5 + p.ph);
    ctx.fillStyle = theme.particle;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * 3.2, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = alpha * (0.35 + 0.65 * pulse);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, TAU);
    ctx.fill();
    return;
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.fillStyle = theme.particle;

  if (p.kind === 'petal') {
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, TAU);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -p.r);
    ctx.quadraticCurveTo(p.r * 0.9, -p.r * 0.15, 0, p.r);
    ctx.quadraticCurveTo(-p.r * 0.9, -p.r * 0.15, 0, -p.r);
    ctx.fill();
    ctx.strokeStyle = theme.particle;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(0, -p.r);
    ctx.lineTo(0, p.r);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 背景画布：星星 / 地平线 / 星环 / 微尘 / 季节粒子。
 * 粒子状态放在 effect 闭包里，渲染循环不进入 React 的 state，
 * 避免 60fps 触发重渲染；随机流由日期种子决定，同日稳定、次日变化。
 */
export function useBackgroundCanvas({
  prefersReduced,
  sceneRef,
  season,
  seed,
  holidayAccent
}: Options): BackgroundApi {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const apiRef = useRef<{
    resize: () => void;
    measure: () => void;
    reset: () => void;
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const theme = SEASONS[season].canvas;
    const kind = SEASONS[season].particle;
    const recipe = backgroundRecipe(seed, season);

    const makeRng = (): (() => number) => mulberry32(hashSeed(seed ^ SEASON_SALT[season]));
    let rng = makeRng();
    const rnd = (a: number, b: number): number => a + rng() * (b - a);
    // 循环里回绕位置走独立随机流：不消耗建景用的 rng，同一天的粒子分布不随运行时长漂移
    const wrapRng = mulberry32(hashSeed(seed ^ WRAP_SALT));
    const wrapRnd = (a: number, b: number): number => a + wrapRng() * (b - a);

    const deco: Deco = {
      stars: [],
      dust: [],
      particles: [],
      horizon: [],
      halo: null,
      accent: { aurora: [], meteors: [], bokeh: [], wind: [] },
      groundY: 0
    };

    let W = 0;
    let H = 0;
    let DPR = 1;
    let t0 = performance.now();
    let last = t0;
    let raf = 0;
    let running = true;

    const density = prefersReduced ? 1 : recipe.density;
    const speed = prefersReduced ? 1 : recipe.speed;
    const wind = prefersReduced ? 0 : recipe.wind;
    // 每天一种点缀形态；节日当天覆盖；开启「减少动态效果」时整体关闭
    const accentKind: AccentKind = prefersReduced ? 'none' : (holidayAccent ?? pickAccent(seed, season));

    const buildDeco = (): void => {
      rng = makeRng();
      const stars: Star[] = [];
      const starBase =
        season === 'summer'
          ? clamp((W * H) / 42000, 8, 20)
          : clamp((W * H) / 26000, 14, 34);
      const starCount = Math.round(starBase * density);
      for (let i = 0; i < starCount; i++) {
        stars.push({
          x: rnd(W * 0.03, W * 0.97),
          y: rnd(H * 0.05, H * 0.72),
          r: rnd(0.7, 1.7),
          o: rnd(0.25, 0.6),
          ph: rnd(0, TAU),
          at: TIMELINE.bg.stars + i * TIMELINE.bg.starStep,
          big: rng() > 0.86
        });
      }
      deco.stars = stars;

      const dust: Dust[] = [];
      const dustCount = prefersReduced ? 18 : Math.round(clamp(W / 26, 26, 70) * density);
      for (let i = 0; i < dustCount; i++) {
        dust.push({
          x: rnd(0, W),
          y: rnd(0, H),
          r: rnd(0.4, 1.4),
          vy: rnd(5, 20) * speed,
          vx: rnd(-4, 4) * speed + wind * 3,
          a: rnd(0.1, 0.26),
          ph: rnd(0, TAU)
        });
      }
      deco.dust = dust;

      const particles: Particle[] = [];
      if (kind === 'snow') {
        // 冬季雪花：远 / 中 / 近三层景深，减少动效时不生成
        if (!prefersReduced) {
          particles.push(
            ...createSnowParticles({ width: W, height: H, density, speed, wind, rng })
          );
        }
      } else {
        const total = prefersReduced
          ? kind === 'firefly'
            ? 6
            : 0
          : Math.round(particleCount(kind, W) * density);
        for (let i = 0; i < total; i++) {
          particles.push({
            x: rnd(0, W),
            y: rnd(-H * 0.2, H * 0.9),
            r: particleRadius(kind, rng),
            vy: kind === 'firefly' ? rnd(-2, 2) * speed : rnd(9, 22) * speed,
            vx: kind === 'firefly' ? rnd(-3, 3) * speed + wind * 2 : rnd(-3, 3) * speed + wind * 6,
            a: rnd(0.14, 0.32),
            ph: rnd(0, TAU),
            rot: rnd(0, TAU),
            spin: kind === 'firefly' ? 0 : rnd(0.2, 0.7),
            at: 1.6 + i * 0.12,
            kind,
            sway: kind === 'firefly' ? 0 : 8.4,
            swaySpeed: 0.6
          });
        }
      }
      deco.particles = particles;

      const gy = deco.groundY || H * 0.775;
      const horizon: Point[] = [];
      for (let i = 0; i <= 56; i++) {
        const u = i / 56;
        const win = Math.min(1, Math.abs(u - 0.5) * 1.9);
        horizon.push({
          x: u * (W + 20) - 10,
          y: gy + Math.sin(u * 8.3) * 3.5 * win * recipe.horizon
        });
      }
      deco.horizon = horizon;

      deco.accent = buildAccent(
        accentKind,
        mulberry32(hashSeed(seed ^ ACCENT_SALT)),
        W,
        H,
        density,
        speed
      );
    };

    const measure = (): void => {
      const scene = sceneRef.current;
      if (!scene) return;
      const rect = scene.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const groundRef = scene.querySelector<SVGElement>('.ground-ref');
      const groundRect = groundRef?.getBoundingClientRect();
      deco.groundY =
        groundRect && groundRect.top > 0 ? groundRect.top : rect.top + rect.height * (428 / 470);
      // 冬季星环只围绕实际存在的顶星（圣诞树模板的 .star）；其它冬季场景不画空心光环
      const star = season === 'winter' ? scene.querySelector<SVGElement>('.star') : null;
      const starRect = star?.getBoundingClientRect();
      deco.halo =
        starRect && starRect.width > 0 && starRect.height > 0
          ? {
              x: starRect.left + starRect.width / 2,
              y: starRect.top + starRect.height / 2,
              r: Math.min(rect.width, rect.height) * (0.17 + recipe.haloShift * 0.015)
            }
          : null;
    };

    const doResize = (): void => {
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      measure();
      buildDeco();
    };

    const frame = (now: number): void => {
      if (!running) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const elapsed = (now - t0) / 1000;
      const accentAlpha = smooth(clamp((elapsed - TIMELINE.bg.accent) / 1.2, 0, 1));
      ctx.clearRect(0, 0, W, H);

      // 星星
      for (let i = 0; i < deco.stars.length; i++) {
        const s = deco.stars[i];
        const a = smooth(clamp((elapsed - s.at) / 0.7, 0, 1));
        if (a <= 0) continue;
        const tw = 0.6 + 0.4 * Math.sin(elapsed * 0.9 * recipe.twinkle + s.ph);
        ctx.globalAlpha = a * s.o * tw;
        if (s.big) {
          drawSparkle(ctx, s.x, s.y, s.r * 3.2, theme.star);
          ctx.fillStyle = theme.star;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 0.7, 0, TAU);
          ctx.fill();
        } else {
          ctx.fillStyle = theme.star;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // 极光：最底层的点缀，压在地平线之下
      if (accentAlpha > 0) {
        for (let i = 0; i < deco.accent.aurora.length; i++) {
          drawAurora(ctx, deco.accent.aurora[i], W, elapsed, theme.accent, accentAlpha);
        }
      }

      // 地平线
      strokePolyline(
        ctx,
        deco.horizon,
        smooth(clamp((elapsed - TIMELINE.bg.horizon) / 1.3, 0, 1)),
        theme.horizon,
        1
      );

      // 风带：地平线之上、星环与微尘之下
      if (accentAlpha > 0) {
        for (let i = 0; i < deco.accent.wind.length; i++) {
          drawWind(ctx, deco.accent.wind[i], W, elapsed, theme.accent, accentAlpha);
        }
      }

      // 星环：围绕实际顶星缓慢呼吸（减少动效时保持静止）
      const hp = smooth(clamp((elapsed - TIMELINE.bg.halo) / 0.9, 0, 1));
      if (hp > 0 && deco.halo) {
        const breathe = prefersReduced ? 1 : 1 + Math.sin(elapsed * 1.4) * 0.04;
        ctx.beginPath();
        ctx.arc(
          deco.halo.x,
          deco.halo.y,
          deco.halo.r * (0.82 + 0.18 * hp) * breathe,
          0,
          TAU
        );
        ctx.strokeStyle = theme.halo;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // 微尘
      const da = smooth(clamp((elapsed - 0.25) / 1.2, 0, 1));
      for (let i = 0; i < deco.dust.length; i++) {
        const d = deco.dust[i];
        d.y += d.vy * dt;
        d.x += d.vx * dt + Math.sin(elapsed * 0.55 + d.ph) * 3.6 * dt;
        if (d.y - d.r > H) {
          d.y = -d.r;
          d.x = wrapRnd(0, W);
        }
        if (d.x < -4) d.x = W + 4;
        if (d.x > W + 4) d.x = -4;
        ctx.globalAlpha = d.a * da;
        ctx.fillStyle = theme.dust;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, TAU);
        ctx.fill();
      }

      // 流星：微尘之后、季节粒子之前
      if (accentAlpha > 0) {
        for (let i = 0; i < deco.accent.meteors.length; i++) {
          const m = deco.accent.meteors[i];
          if (m.wait > 0) {
            m.wait -= dt;
            continue;
          }
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.x < -m.len * 2 || m.y > H + m.len) {
            m.x = wrapRnd(0, W);
            m.y = -H * 0.08;
            m.wait = 1.2 + wrapRnd(0, 2.4);
            continue;
          }
          drawMeteor(ctx, m, theme.accent, accentAlpha);
        }
      }

      // 季节粒子：花瓣 / 落叶 / 雪花 / 萤火
      for (let i = 0; i < deco.particles.length; i++) {
        const p = deco.particles[i];
        const pa = smooth(clamp((elapsed - p.at) / 1, 0, 1));
        if (pa <= 0) continue;

        if (p.kind === 'firefly') {
          p.x += (Math.sin(elapsed * 0.4 + p.ph) * 9.6 + wind * 3.6) * dt;
          p.y += Math.cos(elapsed * 0.33 + p.ph) * 7.8 * dt;
          if (p.x < 8) p.x = W - 8;
          if (p.x > W - 8) p.x = 8;
          if (p.y < 8) p.y = H * 0.7;
          if (p.y > H * 0.9) p.y = 8;
        } else {
          p.y += p.vy * dt;
          p.x += (p.vx + Math.sin(elapsed * (p.swaySpeed ?? 0.6) + p.ph) * (p.sway ?? 8.4)) * dt;
          p.rot += p.spin * dt;
          if (p.y - p.r > H) {
            p.y = -p.r;
            p.x = wrapRnd(0, W);
            p.rot = wrapRnd(0, TAU);
          }
          if (p.x < -8) p.x = W + 8;
          if (p.x > W + 8) p.x = -8;
        }

        drawParticle(ctx, p, Math.min(1, p.a * pa), theme, elapsed);
      }

      // 光斑：最上层的柔光点
      if (accentAlpha > 0) {
        for (let i = 0; i < deco.accent.bokeh.length; i++) {
          const b = deco.accent.bokeh[i];
          b.x += b.vx * dt + Math.sin(elapsed * 0.4 + b.ph) * 6 * dt;
          b.y += b.vy * dt;
          if (b.y + b.r < 0) {
            b.y = H + b.r;
            b.x = wrapRnd(0, W);
          }
          if (b.x < -b.r) b.x = W + b.r;
          if (b.x > W + b.r) b.x = -b.r;
          drawBokeh(ctx, b, theme.accent, accentAlpha);
        }
      }
      ctx.globalAlpha = 1;

      raf = requestAnimationFrame(frame);
    };

    apiRef.current = {
      resize: doResize,
      measure,
      reset: () => {
        t0 = performance.now();
        last = t0;
        for (let i = 0; i < deco.accent.meteors.length; i++) {
          const m = deco.accent.meteors[i];
          m.x = wrapRnd(0, W);
          m.y = -H * 0.08;
          m.wait = 0.4 + i * 1.4;
        }
      }
    };

    doResize();
    raf = requestAnimationFrame(frame);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      apiRef.current = null;
    };
  }, [prefersReduced, sceneRef, season, seed, holidayAccent]);

  const resize = useCallback(() => apiRef.current?.resize(), []);
  const measure = useCallback(() => apiRef.current?.measure(), []);
  const reset = useCallback(() => apiRef.current?.reset(), []);

  return { canvasRef, resize, measure, reset };
}
