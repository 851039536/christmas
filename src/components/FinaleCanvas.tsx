import { useEffect, useRef, useState } from 'react';
import { createFinalePainter } from '../lib/finaleRenderer';
import type { FinalePainter } from '../lib/finaleRenderer';
import type { FinaleScenePlan } from '../lib/finaleScene';

interface Props {
  plan: FinaleScenePlan;
  reduced: boolean;
  paused: boolean;
}

/**
 * 画面是装饰层：树、灯与雪都在这一块画布里，真实按钮由终章组件叠在上面。
 * 创建画笔是重活，只在尺寸或种子改变时做；开关看图层只停/续动画循环。
 */
export function FinaleCanvas({ plan, reduced, paused }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const painterRef = useRef<FinalePainter | null>(null);
  const timeRef = useRef(0);
  const pointerTargetRef = useRef({ x: 0, y: 0 });
  const [unavailable, setUnavailable] = useState(false);
  const planKey = `${plan.seed}:${plan.width}:${plan.height}:${plan.compact ? 1 : 0}`;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    timeRef.current = 0;
    const painter = createFinalePainter(canvas, plan);
    painterRef.current = painter;
    setUnavailable(!painter);
    return () => {
      painterRef.current = null;
    };
    // plan 对象只在视口或种子变化时替换；planKey 表达这个生命周期
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planKey]);

  useEffect(() => {
    const painter = painterRef.current;
    if (!painter) return;
    let raf = 0;
    let last = 0;
    const render = () => {
      painter.draw(timeRef.current, {
        reduced,
        entryElapsed: reduced ? 10 : timeRef.current,
        pointerX: pointerTargetRef.current.x,
        pointerY: pointerTargetRef.current.y
      });
    };

    if (reduced) {
      render();
      return;
    }
    if (paused) {
      render();
      return;
    }

    const tick = (now: number) => {
      if (!last) last = now;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      timeRef.current += dt;
      render();
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [planKey, reduced, paused]);

  useEffect(() => {
    pointerTargetRef.current = { x: 0, y: 0 };
    if (reduced || !window.matchMedia('(pointer: fine)').matches) return;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const x = Math.min(1, Math.max(-1, (event.clientX / window.innerWidth - 0.5) * 2));
      const y = Math.min(1, Math.max(-1, (event.clientY / window.innerHeight - 0.5) * 2));
      pointerTargetRef.current = { x, y };
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [reduced]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className={`finale__canvas${unavailable ? ' is-unavailable' : ''}`}
        aria-hidden="true"
      />
      {unavailable && (
        <div className="finale__fallback" aria-hidden="true">
          <i />
        </div>
      )}
    </>
  );
}
