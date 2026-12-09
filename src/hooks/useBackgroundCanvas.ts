import { useCallback, useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { TIMELINE } from '../config';
import type { Deco, Dust, Flake, Point, Star } from '../types';

export interface BackgroundApi {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  resize: () => void;
  measure: () => void;
  reset: () => void;
  setAct: (index: number) => void;
}

interface Options {
  reduce: boolean;
  treeRef: RefObject<SVGSVGElement | null>;
}

const TAU = Math.PI * 2;
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const smooth = (t: number): number => t * t * (3 - 2 * t);

function drawSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x, y + r);
  ctx.moveTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.strokeStyle = 'rgba(160,136,92,.75)';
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

/**
 * 背景画布：星星 / 地平线 / 星环 / 微尘 / 雪花。
 * 全部状态放在 effect 闭包里，渲染循环不进入 React 的 state，
 * 避免 60fps 触发重渲染。
 */
export function useBackgroundCanvas({ reduce, treeRef }: Options): BackgroundApi {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const apiRef = useRef<{
    resize: () => void;
    measure: () => void;
    reset: () => void;
    setAct: (index: number) => void;
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const deco: Deco = {
      stars: [],
      dust: [],
      flakes: [],
      horizon: [],
      halo: null,
      treeBox: null,
      groundY: 0
    };

    let W = 0;
    let H = 0;
    let DPR = 1;
    let t0 = performance.now();
    let last = t0;
    let mood = 1;
    let raf = 0;
    let running = true;

    const buildDeco = (): void => {
      const stars: Star[] = [];
      const starCount = Math.round(clamp((W * H) / 26000, 14, 34));
      for (let i = 0; i < starCount; i++) {
        stars.push({
          x: rnd(W * 0.03, W * 0.97),
          y: rnd(H * 0.05, H * 0.72),
          r: rnd(0.7, 1.7),
          o: rnd(0.25, 0.6),
          ph: rnd(0, 6.28),
          at: TIMELINE.bg.stars + i * TIMELINE.bg.starStep,
          big: Math.random() > 0.86
        });
      }
      deco.stars = stars;

      const dust: Dust[] = [];
      const dustCount = reduce ? 18 : Math.round(clamp(W / 26, 26, 70));
      for (let i = 0; i < dustCount; i++) {
        dust.push({
          x: rnd(0, W),
          y: rnd(0, H),
          r: rnd(0.4, 1.4),
          vy: rnd(5, 20),
          vx: rnd(-4, 4),
          a: rnd(0.1, 0.26),
          ph: rnd(0, 6.28)
        });
      }
      deco.dust = dust;

      const flakes: Flake[] = [];
      const flakeCount = reduce ? 0 : Math.round(clamp(W / 190, 4, 10));
      for (let i = 0; i < flakeCount; i++) {
        flakes.push({
          x: rnd(0, W),
          y: rnd(-H * 0.2, H * 0.8),
          r: rnd(3.5, 7),
          vy: rnd(9, 20),
          vx: rnd(-3, 3),
          a: rnd(0.16, 0.3),
          ph: rnd(0, 6.28),
          rot: rnd(0, 6.28),
          at: 2.2 + i * 0.18
        });
      }
      deco.flakes = flakes;

      // 地平线（与树根对齐，中间平、两侧微微起伏）
      const gy = deco.groundY || H * 0.775;
      const horizon: Point[] = [];
      for (let i = 0; i <= 56; i++) {
        const u = i / 56;
        const win = Math.min(1, Math.abs(u - 0.5) * 1.9);
        horizon.push({ x: u * (W + 20) - 10, y: gy + Math.sin(u * 8.3) * 3.5 * win });
      }
      deco.horizon = horizon;
    };

    const measure = (): void => {
      const tree = treeRef.current;
      if (!tree) return;
      const r = tree.getBoundingClientRect();
      if (!r.width || !r.height) return;
      deco.treeBox = {
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height
      };
      deco.groundY = r.top + r.height * (428 / 470);
      const starY = r.top + r.height * (14 / 470);
      deco.halo = { x: r.left + r.width * 0.5, y: starY, r: Math.min(r.width, r.height) * 0.17 };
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
      const el = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);

      // 星星
      for (let i = 0; i < deco.stars.length; i++) {
        const s = deco.stars[i];
        const a = smooth(clamp((el - s.at) / 0.7, 0, 1));
        if (a <= 0) continue;
        const tw = 0.6 + 0.4 * Math.sin(el * 0.9 + s.ph);
        ctx.globalAlpha = a * s.o * tw;
        if (s.big) {
          drawSparkle(ctx, s.x, s.y, s.r * 3.2);
          ctx.fillStyle = '#a08a5e';
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 0.7, 0, TAU);
          ctx.fill();
        } else {
          ctx.fillStyle = '#8c7d63';
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // 地平线
      strokePolyline(
        ctx,
        deco.horizon,
        smooth(clamp((el - TIMELINE.bg.horizon) / 1.3, 0, 1)),
        'rgba(120,110,92,.30)',
        1
      );

      // 星星光环
      const hp = smooth(clamp((el - TIMELINE.bg.halo) / 0.9, 0, 1));
      if (hp > 0 && deco.halo) {
        ctx.beginPath();
        ctx.arc(deco.halo.x, deco.halo.y, deco.halo.r * (0.82 + 0.18 * hp), 0, TAU);
        ctx.strokeStyle = `rgba(178,145,90,${(0.16 * hp).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // 微尘
      const da = smooth(clamp((el - 0.25) / 1.2, 0, 1));
      for (let i = 0; i < deco.dust.length; i++) {
        const d = deco.dust[i];
        d.y += d.vy * dt;
        d.x += d.vx * dt + Math.sin(el * 0.55 + d.ph) * 0.06;
        if (d.y - d.r > H) {
          d.y = -d.r;
          d.x = rnd(0, W);
        }
        if (d.x < -4) d.x = W + 4;
        if (d.x > W + 4) d.x = -4;
        ctx.globalAlpha = d.a * da;
        ctx.fillStyle = '#6f7883';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, TAU);
        ctx.fill();
      }

      // 小雪花（愿幕略微增强）
      for (let i = 0; i < deco.flakes.length; i++) {
        const f = deco.flakes[i];
        const fa = smooth(clamp((el - f.at) / 1, 0, 1));
        if (fa <= 0) continue;
        f.y += f.vy * dt * mood;
        f.x += f.vx * dt + Math.sin(el * 0.6 + f.ph) * 0.12;
        f.rot += 0.24 * dt;
        if (f.y - f.r > H) {
          f.y = -f.r;
          f.x = rnd(0, W);
        }
        ctx.globalAlpha = Math.min(1, f.a * fa * mood);
        ctx.strokeStyle = '#77808c';
        ctx.lineWidth = 0.8;
        for (let k = 0; k < 3; k++) {
          const ang = f.rot + (k * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(f.x - Math.cos(ang) * f.r, f.y - Math.sin(ang) * f.r);
          ctx.lineTo(f.x + Math.cos(ang) * f.r, f.y + Math.sin(ang) * f.r);
          ctx.stroke();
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
      },
      setAct: (i: number) => {
        mood = i >= 3 ? 1.35 : 1;
      }
    };

    doResize();
    raf = requestAnimationFrame(frame);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      apiRef.current = null;
    };
  }, [reduce, treeRef]);

  const resize = useCallback(() => apiRef.current?.resize(), []);
  const measure = useCallback(() => apiRef.current?.measure(), []);
  const reset = useCallback(() => apiRef.current?.reset(), []);
  const setAct = useCallback((index: number) => apiRef.current?.setAct(index), []);

  return { canvasRef, resize, measure, reset, setAct };
}
