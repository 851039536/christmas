import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnimationEvent as ReactAnimationEvent } from 'react';
import { PAGE_MOTION } from '../config';
import { dayInfo, monthKeyOf } from '../lib/calendar';
import {
  INITIAL_MOTION_STATE,
  reduceMotion
} from '../lib/pageTransition';
import type { ActiveMotion, MotionEvent } from '../lib/pageTransition';
import { routeId, transitionBetween } from './useHashRoute';
import type { Route, StepDirection, TransitionSpec } from './useHashRoute';

export interface ViewState {
  id: number;
  route: Route;
  /** 经整页交接到达：贺卡用短促的到达态，不重放完整入场 */
  arrival: boolean;
  dayDirection: StepDirection;
  monthDirection: StepDirection;
}

export type TransitionPhase = 'stable' | 'covering' | 'holding' | 'revealing';

const NO_STEP: StepDirection = 'none';
const FALLBACK_SLACK_MS = 180;

function todayMonthKey(): string {
  const today = dayInfo();
  return monthKeyOf(today.year, today.month);
}

interface Options {
  route: Route;
  prefersReduced: boolean;
  /** 整页交接真正落地，或同时到达的最终目的地已稳定时触发一次 */
  onLanded: (route: Route) => void;
  /** 日历原地翻月，由 App 播报月份 */
  onMonthChanged: (route: Route) => void;
  /** 图鉴原地切季 / 年度原地切年，由 App 播报目的地 */
  onInPlaceChanged: (route: Route) => void;
  /** 测试可注入；生产默认为 Math.random */
  random?: () => number;
}

export interface PageTransition {
  view: ViewState;
  phase: TransitionPhase;
  motion: ActiveMotion | null;
  clearArrival: () => void;
  onAnimationEnd: (event: ReactAnimationEvent<HTMLDivElement>) => void;
}

/**
 * 路由到画面之间的唯一协调者：
 * - 同一时刻只显示一个 ViewState；
 * - 整页交接由 token 保护的动画事件推进，超时定时器只兜底；
 * - 新导航永远以最新路由为准，旧目的地不抢焦点也不播报。
 */
export function usePageTransition({
  route,
  prefersReduced,
  onLanded,
  onMonthChanged,
  onInPlaceChanged,
  random
}: Options): PageTransition {
  const [view, setView] = useState<ViewState>(() => ({
    id: 0,
    route,
    arrival: false,
    dayDirection: NO_STEP,
    monthDirection: NO_STEP
  }));
  const [session, setSession] = useState(INITIAL_MOTION_STATE);

  const viewRef = useRef(view);
  const sessionRef = useRef(session);
  const seqRef = useRef(0);
  const routeRef = useRef(route);
  const reducedRef = useRef(prefersReduced);
  const randomRef = useRef(random ?? Math.random);
  const landedRef = useRef(onLanded);
  const monthChangedRef = useRef(onMonthChanged);
  const inPlaceChangedRef = useRef(onInPlaceChanged);

  // 回调与异步动画读取最新输入；声明顺序保证它先于下面的路由对账 effect 执行
  useEffect(() => {
    routeRef.current = route;
    reducedRef.current = prefersReduced;
    randomRef.current = random ?? Math.random;
    landedRef.current = onLanded;
    monthChangedRef.current = onMonthChanged;
    inPlaceChangedRef.current = onInPlaceChanged;
  });

  const dispatchMotion = useCallback((event: MotionEvent): boolean => {
    const previous = sessionRef.current;
    const next = reduceMotion(previous, event);
    if (next === previous) return false;
    sessionRef.current = next;
    setSession(next);
    return true;
  }, []);

  const commitView = useCallback((next: ViewState) => {
    viewRef.current = next;
    setView(next);
  }, []);

  const commitInPlace = useCallback(
    (target: Route, spec: TransitionSpec) => {
      const current = viewRef.current;
      if (target.name === 'days' && spec.kind === 'month') {
        commitView({
          ...current,
          route: target,
          dayDirection: NO_STEP,
          monthDirection: spec.monthDirection
        });
        monthChangedRef.current(target);
        return;
      }
      commitView({ ...current, route: target });
      inPlaceChangedRef.current(target);
    },
    [commitView]
  );

  const reconcile = useCallback(() => {
    const active = sessionRef.current.active;
    if (active) {
      // 目标没变就继续走；但减少动效必须立刻收掉遮罩，即使目标仍是同一个目的地
      if (routeId(routeRef.current) === routeId(active.to) && !reducedRef.current) return;
      const wasCommitted = active.stage !== 'covering';
      dispatchMotion({ type: 'cancel' });
      const committed = viewRef.current;
      if (routeId(committed.route) === routeId(routeRef.current)) {
        // 已经换上的页面被最新导航留在原地：补上这次落地，不再创建第二轮交接
        if (wasCommitted) landedRef.current(committed.route);
        return;
      }
    }

    const current = viewRef.current;
    const target = routeRef.current;
    if (routeId(current.route) === routeId(target)) return;

    if (reducedRef.current) {
      commitView({
        id: (seqRef.current += 1),
        route: target,
        arrival: true,
        dayDirection: NO_STEP,
        monthDirection: NO_STEP
      });
      landedRef.current(target);
      return;
    }

    const spec = transitionBetween(current.route, target, todayMonthKey());

    if (current.route.name === 'days' && target.name === 'days') {
      if (spec.kind === 'month') commitInPlace(target, spec);
      return;
    }
    if (current.route.name === 'scenes' && target.name === 'scenes') {
      commitInPlace(target, spec);
      return;
    }
    if (current.route.name === 'year' && target.name === 'year') {
      commitInPlace(target, spec);
      return;
    }

    if (spec.kind !== 'page' && spec.kind !== 'day') return;

    dispatchMotion({
      type: 'start',
      from: current.route,
      to: target,
      dayDirection: spec.dayDirection,
      random: randomRef.current
    });
  }, [commitInPlace, commitView, dispatchMotion]);

  // 新路由到达，或系统「减少动态效果」在交接途中切换
  useEffect(() => {
    reconcile();
  }, [route, prefersReduced, reconcile]);

  const finishCover = useCallback(
    (token: number) => {
      const active = sessionRef.current.active;
      if (!active || active.token !== token || active.stage !== 'covering') return;
      if (routeId(routeRef.current) !== routeId(active.to)) {
        reconcile();
        return;
      }
      const advanced = dispatchMotion({ type: 'cover-end', token });
      if (!advanced) return;
      commitView({
        id: (seqRef.current += 1),
        route: active.to,
        arrival: true,
        dayDirection: active.dayDirection,
        monthDirection: NO_STEP
      });
    },
    [commitView, dispatchMotion, reconcile]
  );

  const finishPaint = useCallback(
    (token: number) => {
      const active = sessionRef.current.active;
      if (!active || active.token !== token || active.stage !== 'painting') return;
      if (routeId(routeRef.current) !== routeId(active.to)) {
        reconcile();
        return;
      }
      dispatchMotion({ type: 'paint-end', token });
    },
    [dispatchMotion, reconcile]
  );

  const finishReveal = useCallback(
    (token: number) => {
      const active = sessionRef.current.active;
      if (!active || active.token !== token || active.stage !== 'revealing') return;
      if (reducedRef.current || routeId(routeRef.current) !== routeId(active.to)) {
        reconcile();
        return;
      }
      const advanced = dispatchMotion({ type: 'reveal-end', token });
      if (!advanced) return;
      landedRef.current(active.to);
    },
    [dispatchMotion, reconcile]
  );

  // 动画事件是正常推进路径；每个阶段都有一个兜底定时器或绘制屏障
  useEffect(() => {
    const active = session.active;
    if (!active) return;
    const { token, stage } = active;

    if (stage === 'covering') {
      const timer = window.setTimeout(
        () => finishCover(token),
        PAGE_MOTION.coverMs + FALLBACK_SLACK_MS
      );
      return () => window.clearTimeout(timer);
    }

    if (stage === 'revealing') {
      const timer = window.setTimeout(
        () => finishReveal(token),
        PAGE_MOTION.revealMs + FALLBACK_SLACK_MS
      );
      return () => window.clearTimeout(timer);
    }

    // 新页在完全盖住的遮罩下完成挂载；连续两帧后，首帧已经绘制出来
    let first = 0;
    let second = 0;
    first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => finishPaint(token));
    });
    return () => {
      window.cancelAnimationFrame(first);
      window.cancelAnimationFrame(second);
    };
  }, [session.active, finishCover, finishPaint, finishReveal]);

  const onAnimationEnd = useCallback(
    (event: ReactAnimationEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement | null;
      if (!target?.classList.contains('page-motion__clock')) return;
      const active = sessionRef.current.active;
      if (!active) return;
      if (event.animationName === 'motionCoverClock') {
        if (active.stage === 'covering') finishCover(active.token);
      } else if (event.animationName === 'motionRevealClock') {
        if (active.stage === 'revealing') finishReveal(active.token);
      }
    },
    [finishCover, finishReveal]
  );

  const clearArrival = useCallback(() => {
    const current = viewRef.current;
    if (!current.arrival) return;
    commitView({ ...current, arrival: false });
  }, [commitView]);

  const active = session.active;
  const phase: TransitionPhase = !active
    ? 'stable'
    : active.stage === 'covering'
      ? 'covering'
      : active.stage === 'painting'
        ? 'holding'
        : 'revealing';

  return {
    view,
    phase,
    motion: active,
    clearArrival,
    onAnimationEnd
  };
}
