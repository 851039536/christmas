import { useCallback, useEffect, useRef, useState } from 'react';
import { CONFIG } from '../config';
import type { Act } from '../types';
import { useBodyActClasses } from './useBodyActClasses';

export interface GoOptions {
  instant?: boolean;
  force?: boolean;
  silent?: boolean;
}

export interface SceneMachine {
  index: number;
  act: Act;
  started: boolean;
  veilOn: boolean;
  busy: boolean;
  go: (i: number, opts?: GoOptions) => void;
  next: () => void;
  prev: () => void;
  start: () => void;
  replay: () => void;
}

interface Options {
  reduce: boolean;
  onActChange?: (index: number) => void;
  onReplay?: () => void;
}

/** 分幕状态机：自动推进 / 手动切换 / 蒙版转场 */
export function useSceneMachine({ reduce, onActChange, onReplay }: Options): SceneMachine {
  const ACTS = CONFIG.acts;
  const [index, setIndex] = useState(-1);
  const [started, setStarted] = useState(false);
  const [veilOn, setVeilOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [runId, setRunId] = useState(0);

  const idxRef = useRef(-1);
  const busyRef = useRef(false);
  const startedRef = useRef(false);
  const reduceRef = useRef(reduce);
  const autoTimerRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const suppressUntilRef = useRef(0);
  const lastWheelRef = useRef(0);
  const touchRef = useRef({ x: 0, y: 0 });
  const goRef = useRef<(i: number, opts?: GoOptions) => void>(() => {});
  const callbacksRef = useRef({ onActChange, onReplay });

  useBodyActClasses(index, started, runId);

  useEffect(() => {
    reduceRef.current = reduce;
  }, [reduce]);

  useEffect(() => {
    callbacksRef.current = { onActChange, onReplay };
  });

  const later = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  const commit = useCallback(
    (i: number, opts: GoOptions = {}) => {
      idxRef.current = i;
      setIndex(i);
      callbacksRef.current.onActChange?.(i);
      window.clearTimeout(autoTimerRef.current);
      if (opts.silent) return;
      const act = ACTS[i];
      if (!reduceRef.current && act && act.auto > 0) {
        autoTimerRef.current = window.setTimeout(() => {
          goRef.current(i + 1, {});
        }, act.auto);
      }
    },
    [ACTS]
  );

  const go = useCallback(
    (i: number, opts: GoOptions = {}) => {
      const target = Math.max(0, Math.min(i, ACTS.length - 1));
      if (target === idxRef.current && !opts.force) return;
      if (busyRef.current && !opts.instant) return;

      window.clearTimeout(autoTimerRef.current);

      if (opts.instant || reduceRef.current) {
        commit(target, opts);
        return;
      }

      busyRef.current = true;
      setBusy(true);
      setVeilOn(true);
      later(() => {
        commit(target, opts);
        setVeilOn(false);
        later(() => {
          busyRef.current = false;
          setBusy(false);
        }, 420);
      }, 240);
    },
    [ACTS.length, commit, later]
  );

  useEffect(() => {
    goRef.current = go;
  }, [go]);

  const next = useCallback(() => {
    if (idxRef.current >= ACTS.length - 1) return;
    go(idxRef.current + 1, {});
  }, [ACTS.length, go]);

  const prev = useCallback(() => {
    if (idxRef.current <= 0) return;
    go(idxRef.current - 1, {});
  }, [go]);

  const start = useCallback(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    setStarted(true);
    idxRef.current = -1;
    go(0, { instant: true });
  }, [go]);

  const replay = useCallback(() => {
    window.clearTimeout(autoTimerRef.current);
    busyRef.current = false;
    setBusy(false);
    idxRef.current = -1;
    setRunId((n) => n + 1);
    callbacksRef.current.onReplay?.();
    go(0, { instant: true, force: true });
  }, [go]);

  useEffect(() => {
    const id = requestAnimationFrame(() => start());
    return () => cancelAnimationFrame(id);
  }, [start]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') start();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [start]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (busyRef.current) return;
      if (Date.now() < suppressUntilRef.current) return;
      const t = e.target;
      if (t instanceof Element && t.closest('.frame,.replay,.acts,a,button,input,label')) return;
      next();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const t = e.target;
      if (t instanceof Element && t.closest('button,input,textarea,select')) return;
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prev();
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (busyRef.current) return;
      const now = Date.now();
      if (now - lastWheelRef.current < 550) return;
      if (Math.abs(e.deltaY) < 8) return;
      lastWheelRef.current = now;
      if (e.deltaY > 0) next();
      else prev();
    };

    const onTouchStart = (e: TouchEvent) => {
      if (!e.changedTouches.length) return;
      touchRef.current = { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchRef.current.x;
      const dy = e.changedTouches[0].clientY - touchRef.current.y;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
      suppressUntilRef.current = Date.now() + 420;
      if (dx < 0) next();
      else prev();
    };

    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });

    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [next, prev]);

  useEffect(
    () => () => {
      window.clearTimeout(autoTimerRef.current);
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    },
    []
  );

  return {
    index,
    act: ACTS[Math.max(0, Math.min(index, ACTS.length - 1))],
    started,
    veilOn,
    busy,
    go,
    next,
    prev,
    start,
    replay
  };
}
