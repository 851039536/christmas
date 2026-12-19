import { useCallback, useEffect, useRef, useState } from 'react';
import { PAGE_MOTION, SEASONS } from './config';
import { AboutPage } from './components/AboutPage';
import { CardPage } from './components/CardPage';
import { DaysPage } from './components/DaysPage';
import { GalleryPage } from './components/GalleryPage';
import { TimelinePage } from './components/TimelinePage';
import { UploadPage } from './components/UploadPage';
import { WishPage } from './components/WishPage';
import { YearPage } from './components/YearPage';
import { dayInfo, parseDayKey, parseMonthKey } from './lib/calendar';
import { surfaceThemeProps } from './lib/pageTheme';
import { photosForDay, STATIC_PHOTOS } from './lib/photos';
import { resolvedSeason, themeForRoute } from './lib/routeTheme';
import { cssVars } from './lib/styles';
import { useHashRoute } from './hooks/useHashRoute';
import type { Route } from './hooks/useHashRoute';
import { usePageTransition } from './hooks/usePageTransition';
import { useReducedMotion } from './hooks/useReducedMotion';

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
  const [announcement, setAnnouncement] = useState('');
  const [landing, setLanding] = useState<{ seq: number; route: Route } | null>(null);
  const landingSeqRef = useRef(0);
  const pageRef = useRef<HTMLDivElement | null>(null);

  const handleLanded = useCallback((landed: Route) => {
    setLanding({ seq: (landingSeqRef.current += 1), route: landed });
  }, []);

  const handleMonthChanged = useCallback((landed: Route) => {
    setAnnouncement(describeMonth(landed));
  }, []);

  const handleInPlaceChanged = useCallback((landed: Route) => {
    setAnnouncement(describeOpened(landed));
  }, []);

  const { view, phase, motion, clearArrival, onAnimationEnd } = usePageTransition({
    route,
    prefersReduced,
    onLanded: handleLanded,
    onMonthChanged: handleMonthChanged,
    onInPlaceChanged: handleInPlaceChanged
  });

  // 等交接收尾这次提交真正落地、inert 已解除，再播报并把焦点交给新页标题
  useEffect(() => {
    if (!landing) return;
    setAnnouncement(describeOpened(landing.route));
    const frame = window.requestAnimationFrame(() => {
      const page = pageRef.current;
      if (!page || page.hasAttribute('inert')) return;
      page.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [landing]);

  const active = phase !== 'covering';
  const pageClass = [
    pageKind(view.route),
    view.arrival ? 'is-arrival' : ''
  ]
    .filter(Boolean)
    .join(' ');

  const today = dayInfo();
  const search = window.location.search;
  const surface = surfaceThemeProps(themeForRoute(view.route, today, search));
  const overlay = motion
    ? surfaceThemeProps(themeForRoute(motion.to, today, search))
    : null;
  const overlayStyle = overlay
    ? cssVars({
      ...(overlay.style as Record<string, string>),
      '--motion-cover': `${PAGE_MOTION.coverMs}ms`,
      '--motion-reveal': `${PAGE_MOTION.revealMs}ms`
      })
    : undefined;

  let content;
  if (view.route.name === 'upload') {
    content = <UploadPage active={active} />;
  } else if (view.route.name === 'wish') {
    content = <WishPage active={active} />;
  } else if (view.route.name === 'about') {
    content = <AboutPage active={active} />;
  } else if (view.route.name === 'timeline') {
    content = <TimelinePage active={active} />;
  } else if (view.route.name === 'year') {
    content = <YearPage year={view.route.year} active={active} />;
  } else if (view.route.name === 'scenes') {
    content = <GalleryPage season={view.route.season} active={active} />;
  } else if (view.route.name === 'days') {
    content = (
      <DaysPage
        month={view.route.month}
        monthDirection={view.monthDirection}
        active={active}
      />
    );
  } else if (view.route.name === 'day') {
    content = (
      <CardPage
        pinnedKey={view.route.key}
        active={active}
        onReplay={clearArrival}
      />
    );
  } else {
    content = <CardPage active={active} onReplay={clearArrival} />;
  }

  return (
    <>
      <div
        key={view.id}
        ref={pageRef}
        className={pageClass}
        data-dir={view.dayDirection}
        inert={phase !== 'stable' || undefined}
        {...surface}
      >
        {content}
      </div>

      {motion && overlay && (
        <div
          className="page-motion"
          data-motion={motion.motion}
          data-phase={motion.stage === 'revealing' ? 'revealing' : 'covering'}
          data-season={overlay['data-season']}
          style={overlayStyle}
          onAnimationEnd={onAnimationEnd}
          aria-hidden="true"
        >
          <span className="page-motion__clock" />
          <span className="page-motion__paper" />
        </div>
      )}

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </>
  );
}
