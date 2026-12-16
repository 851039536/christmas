import { useCallback, useEffect, useRef, useState } from 'react';
import { PAGE_TRANSITION, SEASONS } from './config';
import { AboutPage } from './components/AboutPage';
import { CardPage } from './components/CardPage';
import { DaysPage } from './components/DaysPage';
import { GalleryPage } from './components/GalleryPage';
import { TimelinePage } from './components/TimelinePage';
import { UploadPage } from './components/UploadPage';
import { WishPage } from './components/WishPage';
import { YearPage } from './components/YearPage';
import { dayInfo, monthKeyOf, parseDayKey, parseMonthKey } from './lib/calendar';
import { NEUTRAL_THEME, surfaceProps, themeForDay, themeForHome, themeForMonth } from './lib/pageTheme';
import type { SurfaceTheme } from './lib/pageTheme';
import { photosForDay, STATIC_PHOTOS } from './lib/photos';
import type { Season } from './types';
import { routeId, transitionBetween, useHashRoute } from './hooks/useHashRoute';
import type { Route, StepDirection } from './hooks/useHashRoute';
import { useReducedMotion } from './hooks/useReducedMotion';

interface ViewState {
  id: number;
  route: Route;
  /** 经换页到达的页面：贺卡用短促的到达态，不重放完整入场 */
  arrival: boolean;
  dayDirection: StepDirection;
  monthDirection: StepDirection;
}

type Phase = 'stable' | 'covering' | 'holding' | 'revealing';

const NO_STEP: StepDirection = 'none';

function todayMonthKey(): string {
  const today = dayInfo();
  return monthKeyOf(today.year, today.month);
}

function pageKind(route: Route): string {
  if (route.name === 'days') return 'page page--days';
  if (route.name === 'upload') return 'page page--upload';
  if (route.name === 'timeline') return 'page page--timeline';
  if (route.name === 'year') return 'page page--year';
  if (route.name === 'scenes') return 'page page--scenes';
  if (route.name === 'wish') return 'page page--wish';
  if (route.name === 'about') return 'page page--about';
  return 'page page--card';
}

const SEASON_MONTH: Record<Season, number> = { spring: 4, summer: 7, autumn: 10, winter: 12 };

/** 图鉴所选季节；未指定时跟随今天的季节 */
function resolvedSeason(route: Route, today = dayInfo()): Season {
  if (route.name === 'scenes' && route.season) return route.season;
  return today.season;
}

/** 纸幕要盖成的目标纸色：与即将进入的页面一致 */
function themeForRoute(route: Route): SurfaceTheme {
  const today = dayInfo();
  if (route.name === 'upload') return NEUTRAL_THEME;
  if (
    route.name === 'timeline' ||
    route.name === 'year' ||
    route.name === 'wish' ||
    route.name === 'about'
  ) {
    return themeForMonth(today.year, today.month, today);
  }
  if (route.name === 'scenes') {
    return themeForMonth(today.year, SEASON_MONTH[resolvedSeason(route, today)], today);
  }
  if (route.name === 'days') {
    const current = parseMonthKey(route.month ?? '') ?? { year: today.year, month: today.month };
    return themeForMonth(current.year, current.month, today);
  }
  if (route.name === 'day') {
    const date = parseDayKey(route.key);
    return themeForDay(date ? dayInfo(date) : today);
  }
  return themeForHome(window.location.search);
}

function describeOpened(route: Route): string {
  const today = dayInfo();
  if (route.name === 'timeline') return `已打开时光轴，共 ${STATIC_PHOTOS.length} 张照片`;
  if (route.name === 'year') {
    return `已打开 ${route.year ?? today.year} 年年度概览`;
  }
  if (route.name === 'wish') return '已打开祝福卡';
  if (route.name === 'about') return '已打开关于与玩法';
  if (route.name === 'scenes') {
    const season = resolvedSeason(route, today);
    return `已打开四季图鉴，${SEASONS[season].name} · ${SEASONS[season].en}`;
  }
  if (route.name === 'days') {
    const current = parseMonthKey(route.month ?? '') ?? { year: today.year, month: today.month };
    return `已打开日历，${current.year} 年 ${current.month} 月`;
  }
  if (route.name === 'day') {
    const date = parseDayKey(route.key);
    if (!date) return '已打开单日相册';
    const info = dayInfo(date);
    const count = photosForDay(route.key).length;
    return `已打开 ${info.year} 年 ${info.month} 月 ${info.day} 日，${count > 0 ? `共 ${count} 张照片` : '还没有照片'}`;
  }
  if (route.name === 'upload') return '已打开整理相册';
  return '已回到相册';
}

function describeMonth(route: Route): string {
  const today = dayInfo();
  const current = parseMonthKey(route.name === 'days' ? (route.month ?? '') : '') ?? {
    year: today.year,
    month: today.month
  };
  return `已切换到 ${current.year} 年 ${current.month} 月`;
}

export default function App() {
  const route = useHashRoute();
  const prefersReduced = useReducedMotion();
  const [view, setView] = useState<ViewState>(() => ({
    id: 0,
    route,
    arrival: false,
    dayDirection: NO_STEP,
    monthDirection: NO_STEP
  }));
  const [phase, setPhase] = useState<Phase>('stable');
  const [announcement, setAnnouncement] = useState('');

  const pageRef = useRef<HTMLDivElement | null>(null);
  const seqRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const focusPendingRef = useRef(false);

  // 计时器/事件回调读取最新状态；由 effect 同步，避免闭包拿到旧路由或旧阶段
  const viewRef = useRef(view);
  const phaseRef = useRef(phase);
  const routeRef = useRef(route);
  useEffect(() => {
    viewRef.current = view;
    phaseRef.current = phase;
    routeRef.current = route;
  }, [view, phase, route]);

  // 过渡时长只有 config 一份来源，CSS 从根元素上的变量读取
  useEffect(() => {
    const style = document.documentElement.style;
    style.setProperty('--veil-cover', `${PAGE_TRANSITION.coverMs}ms`);
    style.setProperty('--veil-reveal', `${PAGE_TRANSITION.revealMs}ms`);
    style.setProperty('--page-enter', `${PAGE_TRANSITION.enterMs}ms`);
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
  }, []);

  // 卸载时清掉未完成的计时器
  useEffect(() => clearTimers, [clearTimers]);

  const beginTransition = useCallback(() => {
    setPhase('covering');
    timersRef.current.push(
      window.setTimeout(() => {
        // 纸幕已完全盖住视口：此刻才替换页面，旧页不会在淡出途中变色
        const target = routeRef.current;
        const from = viewRef.current.route;
        const spec = transitionBetween(from, target, todayMonthKey());
        const inPlace = from.name === 'days' && target.name === 'days';
        const next: ViewState = inPlace
          ? {
              ...viewRef.current,
              route: target,
              dayDirection: NO_STEP,
              monthDirection: spec.kind === 'month' ? spec.monthDirection : NO_STEP
            }
          : {
              id: (seqRef.current += 1),
              route: target,
              arrival: true,
              dayDirection: spec.dayDirection,
              monthDirection: NO_STEP
            };
        viewRef.current = next;
        routeRef.current = target;
        setView(next);
        setPhase('holding');

        timersRef.current.push(
          window.setTimeout(() => {
            setPhase('revealing');
            timersRef.current.push(
              window.setTimeout(() => {
                const settled = routeId(routeRef.current) === routeId(viewRef.current.route);
                if (settled) {
                  focusPendingRef.current = true;
                  setAnnouncement(describeOpened(viewRef.current.route));
                } else {
                  // 期间又来了新导航：不抢焦点、不播报中间页，交给紧接着的下一次交接
                  focusPendingRef.current = false;
                }
                setPhase('stable');
              }, PAGE_TRANSITION.revealMs)
            );
          }, PAGE_TRANSITION.holdMs)
        );
      }, PAGE_TRANSITION.coverMs)
    );
  }, []);

  /**
   * 路由是唯一目标来源：
   * - 日历→日历：原位翻月，不创建纸幕；
   * - 其余换页：纸幕盖住 → 幕后换页 → 揭开；
   * - 减少动效：直接切换，不创建任何过渡层。
   */
  useEffect(() => {
    if (phase !== 'stable') return;

    const target = routeRef.current;
    const from = viewRef.current.route;
    if (routeId(from) === routeId(target)) return;

    const todayMonth = todayMonthKey();
    const spec = transitionBetween(from, target, todayMonth);

    // 同为日历：保持 DaysPage 实例，只换月份与方向（默认当前月与显式当前月也走这里）
    if (from.name === 'days' && target.name === 'days') {
      setView((prev) => ({
        ...prev,
        route: target,
        dayDirection: NO_STEP,
        monthDirection: spec.kind === 'month' ? spec.monthDirection : NO_STEP
      }));
      if (spec.kind === 'month') setAnnouncement(describeMonth(target));
      return;
    }

    // 图鉴内切换季节：保持 GalleryPage 实例，不创建纸幕
    if (from.name === 'scenes' && target.name === 'scenes') {
      setView((prev) => ({ ...prev, route: target }));
      setAnnouncement(describeOpened(target));
      return;
    }

    // 年度概览内切换年份：保持 YearPage 实例，不创建纸幕
    if (from.name === 'year' && target.name === 'year') {
      setView((prev) => ({ ...prev, route: target }));
      setAnnouncement(describeOpened(target));
      return;
    }

    if (prefersReduced) {
      setView({
        id: (seqRef.current += 1),
        route: target,
        arrival: true,
        dayDirection: spec.dayDirection,
        monthDirection: NO_STEP
      });
      setAnnouncement(describeOpened(target));
      window.requestAnimationFrame(() => {
        const heading = pageRef.current?.querySelector<HTMLElement>('h1');
        heading?.focus({ preventScroll: true });
      });
      return;
    }

    beginTransition();
  }, [route, phase, prefersReduced, beginTransition]);

  // 过渡途中改成「减少动态效果」：立即收掉纸幕，直接把最新路由落地
  useEffect(() => {
    if (!prefersReduced) return;
    if (phaseRef.current !== 'stable') {
      clearTimers();
      focusPendingRef.current = false;
      setPhase('stable');
    }
  }, [prefersReduced, clearTimers]);

  // 揭开纸幕后把焦点交给新页面标题；翻月不触发，焦点留在原按钮上
  useEffect(() => {
    if (phase !== 'stable' || !focusPendingRef.current) return;
    focusPendingRef.current = false;
    const frame = window.requestAnimationFrame(() => {
      const heading = pageRef.current?.querySelector<HTMLElement>('h1');
      heading?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [phase]);

  // 在到达态页面点「重播」：退出到达态，恢复完整的逐字 / 描线 / 弹入入场
  const leaveArrival = useCallback(() => {
    setView((prev) => (prev.arrival ? { ...prev, arrival: false } : prev));
  }, []);

  const active = phase !== 'covering';
  const pageClass = [
    pageKind(view.route),
    view.arrival ? 'is-arrival' : '',
    phase === 'holding' || phase === 'revealing' ? 'is-arriving' : ''
  ]
    .filter(Boolean)
    .join(' ');

  const veil = phase !== 'stable' ? surfaceProps(themeForRoute(route)) : null;

  let content;
  if (view.route.name === 'upload') {
    content = <UploadPage active={active} pageRef={pageRef} />;
  } else if (view.route.name === 'wish') {
    content = <WishPage active={active} pageRef={pageRef} />;
  } else if (view.route.name === 'about') {
    content = <AboutPage active={active} pageRef={pageRef} />;
  } else if (view.route.name === 'timeline') {
    content = <TimelinePage active={active} pageRef={pageRef} />;
  } else if (view.route.name === 'year') {
    content = <YearPage year={view.route.year} active={active} pageRef={pageRef} />;
  } else if (view.route.name === 'scenes') {
    content = <GalleryPage season={view.route.season} active={active} pageRef={pageRef} />;
  } else if (view.route.name === 'days') {
    content = (
      <DaysPage
        month={view.route.month}
        monthDirection={view.monthDirection}
        active={active}
        pageRef={pageRef}
      />
    );
  } else if (view.route.name === 'day') {
    content = (
      <CardPage
        pinnedKey={view.route.key}
        active={active}
        pageRef={pageRef}
        onReplay={leaveArrival}
      />
    );
  } else {
    content = <CardPage active={active} pageRef={pageRef} onReplay={leaveArrival} />;
  }

  return (
    <>
      <div
        key={view.id}
        ref={pageRef}
        className={pageClass}
        data-dir={view.dayDirection}
        inert={phase !== 'stable' || undefined}
      >
        {content}
      </div>

      {veil && (
        <div
          className={`page-veil ${phase === 'revealing' ? 'is-reveal' : 'is-cover'}`}
          data-season={veil['data-season']}
          style={veil.style}
          aria-hidden="true"
        />
      )}

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </>
  );
}
