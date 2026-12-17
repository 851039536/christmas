import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { PHOTO_SWAP, SEASONS } from '../config';
import { buildDayPlan, wavePhotos } from '../lib/daily';
import { holidayOf } from '../lib/holidays';
import { applySurfaceTheme, setPageTitle, themeForDay } from '../lib/pageTheme';
import { pickPhotoPool, stepPhotoDay } from '../lib/photoDates';
import { PHOTO_BY_DAY, PHOTO_DAY_LIST, STATIC_PHOTOS } from '../lib/photos';
import type { DayInfo } from '../types';
import { useBackgroundCanvas } from '../hooks/useBackgroundCanvas';
import { useBodyLive } from '../hooks/useBodyLive';
import { useDayInfo } from '../hooks/useDayInfo';
import { usePhotoLayouts } from '../hooks/usePhotoLayouts';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { BackgroundCanvas } from './BackgroundCanvas';
import { EmptyDay } from './EmptyDay';
import { Footer } from './Footer';
import { Masthead } from './Masthead';
import { Photos } from './Photos';
import { ReplayButton } from './ReplayButton';
import { SeasonScene } from './SeasonScene';
import { WingDecor } from './WingDecor';
import { WinterStoryPage } from './WinterStoryPage';
import { Wish } from './Wish';

interface Props {
  /** #/day/YYYY-MM-DD 固定某一天；为空时跟随系统日期 */
  pinnedKey?: string;
  /** 是否为当前活动页面：只有活动页可以写页签标题 */
  active: boolean;
  /** App 的页面容器：主题写到这一层自己的 .page 上，不再写 body */
  pageRef: RefObject<HTMLDivElement | null>;
  /** 重播时通知 App 退出「到达态」，让完整入场动画重新生效 */
  onReplay?: () => void;
}

/** resize 防抖：量完主景与页眉页脚再算布局 */
const RESIZE_DEBOUNCE_MS = 160;

export function CardPage({ pinnedKey, active, pageRef, onReplay }: Props) {
  const day = useDayInfo(pinnedKey);
  const isPinned = Boolean(pinnedKey);
  // 冬季走多幕圣诞故事（照片嵌入主景）；春夏秋保持单页与浮动相框
  if (day.season === 'winter') {
    return (
      <WinterStoryPage
        key={day.key}
        day={day}
        isPinned={isPinned}
        active={active}
        pageRef={pageRef}
        onReplay={onReplay}
      />
    );
  }
  return (
    <CardView
      key={day.key}
      day={day}
      isPinned={isPinned}
      active={active}
      pageRef={pageRef}
      onReplay={onReplay}
    />
  );
}

function CardView({
  day,
  isPinned,
  active,
  pageRef,
  onReplay
}: {
  day: DayInfo;
  isPinned: boolean;
  active: boolean;
  pageRef: RefObject<HTMLDivElement | null>;
  onReplay?: (() => void) | undefined;
}) {
  const theme = SEASONS[day.season];
  const holiday = holidayOf(day);
  // 固定日期的单日页不回退全池：没有当天照片时显示明确的空状态，避免把别的日子当成这一天
  const { pool, hasReal } = useMemo(
    () => pickPhotoPool(day.key, STATIC_PHOTOS, PHOTO_BY_DAY, !isPinned),
    [day.key, isPinned]
  );
  const plan = useMemo(() => buildDayPlan(day, pool), [day, pool]);
  const isEmptyDay = isPinned && !hasReal;

  // 只在「有照片的日期」之间翻页；当天无照片时取插入点两侧
  const prevPhoto = useMemo(() => stepPhotoDay(day.key, PHOTO_DAY_LIST, -1), [day.key]);
  const nextPhoto = useMemo(() => stepPhotoDay(day.key, PHOTO_DAY_LIST, 1), [day.key]);
  const photoIndex = PHOTO_DAY_LIST.indexOf(day.key);
  const prefersReduced = useReducedMotion();

  const [runId, setRunId] = useState(0);
  /** 页内照片轮换的轮次；换日时 CardView 重挂，自然归零 */
  const [wave, setWave] = useState(0);
  const photos = useMemo(() => wavePhotos(plan, pool, wave), [plan, pool, wave]);
  const sceneRef = useRef<SVGSVGElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const footRef = useRef<HTMLElement>(null);
  const wishRef = useRef<HTMLDivElement>(null);

  const title = holiday?.heading?.title ?? theme.title;
  const sub = holiday?.heading?.sub ?? theme.sub;
  /** 农历节日会在页眉多一行农历小字，宽屏下主景相应缩一档，避免压到祝词 */
  const hasLunar = Boolean(holiday && (holiday.lunar || holiday.eve));

  const { canvasRef, resize, measure, reset } = useBackgroundCanvas({
    prefersReduced,
    sceneRef,
    season: day.season,
    seed: day.seed,
    holidayAccent: holiday?.accent
  });
  const { placements, relayout } = usePhotoLayouts({
    plan,
    sceneRef,
    headRef,
    footRef,
    wishRef
  });

  useBodyLive(runId);

  // 主题写到本卡所在的 .page 图层上：用本卡自己的页眉节点向上找，避免依赖父层 ref 的挂载顺序
  useLayoutEffect(() => {
    const page = headRef.current?.closest<HTMLElement>('.page') ?? pageRef.current;
    if (!page) return;
    applySurfaceTheme(page, themeForDay(day));
    if (active) {
      setPageTitle(isPinned ? [title, day.key] : [title, sub]);
    }
  }, [active, day, isPinned, pageRef, title, sub]);

  // 页内照片轮换：图池里还有没露过面的照片时才轮；后台标签页跳过这一轮
  useEffect(() => {
    if (isEmptyDay || prefersReduced || pool.length <= plan.photos.length) return;
    const step = PHOTO_SWAP.intervalSec * 1000 + (day.seed % PHOTO_SWAP.jitterMs);
    const timer = window.setInterval(() => {
      if (!document.hidden) setWave((n) => n + 1);
    }, step);
    return () => window.clearInterval(timer);
  }, [isEmptyDay, prefersReduced, pool.length, plan.photos.length, day.seed]);

  const handleReplay = useCallback(() => {
    onReplay?.();
    setRunId((n) => n + 1);
    reset();
    relayout();
  }, [onReplay, reset, relayout]);

  // 字体加载完成后重新量主景与照片，避免字宽变化导致错位（加载失败也照样量一次）
  useEffect(() => {
    const fonts = document.fonts;
    if (!fonts || !fonts.ready) return;
    let cancelled = false;
    const settle = () => {
      if (cancelled) return;
      measure();
      relayout();
    };
    fonts.ready.then(settle, settle);
    return () => {
      cancelled = true;
    };
  }, [measure, relayout]);

  // resize：防抖后重算画布尺寸与照片布局
  useEffect(() => {
    let timer = 0;
    const handleResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        resize();
        relayout();
      }, RESIZE_DEBOUNCE_MS);
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
    };
  }, [resize, relayout]);

  const footer = (
    <Footer
      footRef={footRef}
      dayKey={day.key}
      isPinned={isPinned}
      realCount={hasReal ? pool.length : 0}
      shownCount={photos.length}
      prevPhoto={prevPhoto}
      nextPhoto={nextPhoto}
      photoIndex={photoIndex}
      photoTotal={PHOTO_DAY_LIST.length}
    />
  );

  if (isEmptyDay) {
    return (
      <>
        <BackgroundCanvas canvasRef={canvasRef} />
        <Masthead headRef={headRef} day={day} theme={theme} anim={plan.anim} />
        <EmptyDay dayKey={day.key} />
        {footer}
      </>
    );
  }

  return (
    <>
      <BackgroundCanvas canvasRef={canvasRef} />
      <WingDecor season={day.season} seed={day.seed} />
      <Masthead headRef={headRef} day={day} theme={theme} anim={plan.anim} />
      <main className={`stage${hasLunar ? ' stage--lunar' : ''}`}>
        <SeasonScene
          key={day.key}
          svgRef={sceneRef}
          season={day.season}
          scene={plan.scene}
          anim={plan.anim}
        />
      </main>
      <Wish
        text={plan.wish}
        wishTitle={holiday?.wishTitle ?? theme.wishTitle}
        wishRef={wishRef}
      />
      {footer}
      <Photos key={runId} photos={photos} anim={plan.anim} placements={placements} />
      <ReplayButton onReplay={handleReplay} />
    </>
  );
}
