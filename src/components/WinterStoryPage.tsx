import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { SEASONS, STORY, TREE_FINALE, WIDE_BP } from '../config';
import { buildDayPlan } from '../lib/daily';
import { holidayOf } from '../lib/holidays';
import { setPageTitle } from '../lib/pageTheme';
import { pickPhotoPool, stepPhotoDay } from '../lib/photoDates';
import { PHOTO_BY_DAY, PHOTO_DAY_LIST, STATIC_PHOTOS } from '../lib/photos';
import { sparklePath, snowflakePath, starPath } from '../lib/sceneKit';
import { cssVars } from '../lib/styles';
import { selectTreePhotos } from '../lib/treeFinale';
import { buildWinterStory } from '../lib/winterStory';
import type { DayInfo } from '../types';
import { useBackgroundCanvas } from '../hooks/useBackgroundCanvas';
import { useBodyLive } from '../hooks/useBodyLive';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { usePointerParallax } from '../hooks/usePointerParallax';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { BackgroundCanvas } from './BackgroundCanvas';
import { EmptyDay } from './EmptyDay';
import { FestiveEdges } from './FestiveEdges';
import { FinaleTree } from './FinaleTree';
import { Footer } from './Footer';
import { Masthead } from './Masthead';
import { ReplayButton } from './ReplayButton';
import { SeasonScene } from './SeasonScene';
import { WingDecor } from './WingDecor';

interface Props {
  day: DayInfo;
  isPinned: boolean;
  /** 是否为当前活动页面：只有活动页可以写页签标题与响应键盘 */
  active: boolean;
  onReplay?: (() => void) | undefined;
}

/** resize 防抖：量完主景再让背景地平线 / 光环对齐 */
const RESIZE_DEBOUNCE_MS = 160;

/** 每次切幕从主景中心炸开的星屑：位置 / 延迟 / 大小固定，由 CSS 变量驱动动画 */
const ACT_SPARKS = [
  { x: -116, y: -58, delay: 0.02, size: 5 },
  { x: 108, y: -72, delay: 0.06, size: 4 },
  { x: -126, y: 6, delay: 0.1, size: 3 },
  { x: 124, y: -14, delay: 0.12, size: 3.5 },
  { x: -82, y: 44, delay: 0.14, size: 3.5 },
  { x: 96, y: 36, delay: 0.16, size: 4.5 },
  { x: -46, y: -86, delay: 0.2, size: 4 },
  { x: 44, y: -92, delay: 0.22, size: 3.2 },
  { x: 60, y: 82, delay: 0.24, size: 3 },
  { x: -54, y: 78, delay: 0.26, size: 3.6 }
] as const;

/** 桌面端中央星环雪轨（viewBox 560，环形半径 244）：旧金 / 松绿小节点按角度错落，随雪环缓慢公转 */
type OrbitKind = 'dot' | 'snow' | 'spark' | 'star';

interface OrbitNode {
  angle: number;
  kind: OrbitKind;
  size: number;
  tone: 'gold' | 'pine';
  delay: number;
}

const ORBIT_RADIUS = 244;
const ORBIT_CENTER = 280;
const ORBIT_NODES: readonly OrbitNode[] = [
  { angle: 8, kind: 'snow', size: 15, tone: 'gold', delay: -0.4 },
  { angle: 38, kind: 'dot', size: 2.6, tone: 'pine', delay: -1.2 },
  { angle: 68, kind: 'star', size: 11, tone: 'gold', delay: -2.1 },
  { angle: 98, kind: 'dot', size: 2.2, tone: 'gold', delay: -0.8 },
  { angle: 128, kind: 'spark', size: 12, tone: 'pine', delay: -1.7 },
  { angle: 158, kind: 'dot', size: 2.8, tone: 'pine', delay: -2.6 },
  { angle: 188, kind: 'snow', size: 13, tone: 'pine', delay: -3.1 },
  { angle: 218, kind: 'dot', size: 2.2, tone: 'gold', delay: -1.4 },
  { angle: 248, kind: 'star', size: 10, tone: 'gold', delay: -0.2 },
  { angle: 278, kind: 'dot', size: 2.6, tone: 'pine', delay: -2.9 },
  { angle: 308, kind: 'spark', size: 11, tone: 'gold', delay: -1.9 },
  { angle: 338, kind: 'snow', size: 12, tone: 'gold', delay: -0.9 }
];

function orbitNodePath(kind: OrbitKind, size: number): string {
  if (kind === 'snow') return snowflakePath(0, 0, size * 0.56);
  if (kind === 'spark') return sparklePath(0, 0, size * 0.55);
  if (kind === 'star') return starPath(0, 0, size * 0.62, size * 0.26, 5);
  return '';
}

/** 桌面端左栏八幕目录的小型线稿符号（与冬季主景同一套细线语汇） */
function ActGlyph({ index }: { index: number }) {
  let shapes: ReactNode;
  if (index === 0) {
    shapes = <path d="M12 3l2.2 6.3L20.5 12l-6.3 2.7L12 21l-2.2-6.3L3.5 12l6.3-2.7Z" />;
  } else if (index === 1) {
    shapes = (
      <>
        <circle cx="12" cy="7.2" r="3" />
        <circle cx="12" cy="15.6" r="5" />
        <path d="M9.6 4.4h4.8M12 4.4V3" />
      </>
    );
  } else if (index === 2) {
    shapes = (
      <>
        <circle cx="12" cy="12" r="7.2" />
        <circle cx="12" cy="12" r="3.4" />
        <path d="M12 4.8V7.4M19.2 12h-2.6" />
      </>
    );
  } else if (index === 3) {
    shapes = (
      <>
        <path d="M3.2 11.2L12 4l8.8 7.2M5.4 9.6V20h13.2V9.6" />
        <path d="M10.3 20v-5h3.4v5" />
        <circle cx="12" cy="11.4" r="1.6" />
      </>
    );
  } else if (index === 4) {
    shapes = (
      <>
        <path d="M3 9h18M5.5 9v11M18.5 9v11M3 20h18" />
        <path d="M8.6 20v-5.6c0-1.8 1.4-3.2 3.4-3.2s3.4 1.4 3.4 3.2V20" />
        <path d="M12 14.2c1.2 1.2 1.2 2.8 0 3.8-1.2-1-1.2-2.6 0-3.8Z" />
      </>
    );
  } else if (index === 5) {
    shapes = (
      <>
        <path d="M4.2 10.2h15.6V20H4.2ZM3 6.8h18v3.4H3Z" />
        <path d="M12 6.8V20M8.4 6.8c-2.2-4 3.6-4.2 3.6.2 0-4.4 5.8-4.2 3.6-.2" />
      </>
    );
  } else if (index === 6) {
    shapes = (
      <>
        <path d="M3 20h18M4.5 20v-5.6L8.6 11l4.1 3.4V20M12.7 20v-7.6L16.3 9.6 20 12.4V20" />
        <path d="M15.4 4a2.6 2.6 0 1 0 2.8 3.6" />
      </>
    );
  } else {
    shapes = (
      <>
        <path d="M9.2 3.4h5.6M12 3.4v3M8.4 9h7.2l1.6 11H6.8ZM9.8 6.4h4.4l1 2.6H8.8Z" />
        <path d="M12 12.2c1.4 1.4 1.4 3.4 0 4.4-1.4-1-1.4-3 0-4.4Z" />
      </>
    );
  }
  return (
    <svg className="story__act-glyph" viewBox="0 0 24 24" aria-hidden="true">
      {shapes}
    </svg>
  );
}

/**
 * 冬季圣诞故事页：8 幕自动播放 + 手动切换，
 * 每幕是一套冬季 SVG 主景，照片直接嵌在场景槽位里；
 * 第 8 幕之后进入全屏终章，由「再看一遍」回到第一幕并换一批照片。
 */
export function WinterStoryPage({ day, isPinned, active, onReplay }: Props) {
  const theme = SEASONS.winter;
  const holiday = holidayOf(day);
  const { pool, hasReal } = useMemo(
    () => pickPhotoPool(day.key, STATIC_PHOTOS, PHOTO_BY_DAY, !isPinned),
    [day.key, isPinned]
  );
  const isEmptyDay = isPinned && !hasReal;
  const prevPhoto = useMemo(() => stepPhotoDay(day.key, PHOTO_DAY_LIST, -1), [day.key]);
  const nextPhoto = useMemo(() => stepPhotoDay(day.key, PHOTO_DAY_LIST, 1), [day.key]);
  const photoIndex = PHOTO_DAY_LIST.indexOf(day.key);
  const prefersReduced = useReducedMotion();
  usePointerParallax(!prefersReduced);
  const anim = useMemo(() => buildDayPlan(day, pool).anim, [day, pool]);

  const [runId, setRunId] = useState(0);
  const [actIndex, setActIndex] = useState(0);
  const [wave, setWave] = useState(0);
  /** 终章全屏圣诞树：第 8 幕之后进入，停留到用户主动返回或重播 */
  const [finaleOpen, setFinaleOpen] = useState(false);
  /** 从终章返回第 8 幕后暂停自动播放，避免 3 秒后又自动弹回终章 */
  const [autoPaused, setAutoPaused] = useState(false);
  /** 翻幕方向：决定新一幕从右侧还是左侧滑入（重播 / 首屏为 none） */
  const [stepDir, setStepDir] = useState<'next' | 'prev' | 'none'>('none');
  /** 标签页是否隐藏：隐藏时暂停自动推进与进度条，回到前台后重新计满一幕 */
  const [pageHidden, setPageHidden] = useState(() => document.hidden);
  const [timerTick, setTimerTick] = useState(0);
  const plan = useMemo(() => buildWinterStory(day, pool, wave), [day, pool, wave]);
  const totalActs = plan.acts.length;
  const safeIndex = Math.min(actIndex, totalActs - 1);
  const act = plan.acts[safeIndex] ?? plan.acts[0];
  /** 农历节日会在页眉多一行农历小字，宽屏下主景相应缩一档，保证翻幕不压页眉页脚 */
  const hasLunar = Boolean(holiday && (holiday.lunar || holiday.eve));
  const isLast = safeIndex === totalActs - 1;
  /** 末幕的收尾祝词单独成行；宽屏据此为主景让出这一行的高度 */
  const showWish = isLast && plan.wish !== act.narration;
  /** 右栏拍立得只展示本幕真正有图（落入槽位或回落）的照片；无图时给占位 */
  const actPhotos = act.photos.filter((src): src is string => Boolean(src));

  const sceneRef = useRef<SVGSVGElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const footRef = useRef<HTMLElement>(null);
  const swipeRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const closeFocusRef = useRef(false);

  /** 相册回忆最多取桌面 30 张、窄屏 15 张；真正上树的是其中少量吊坠 */
  const isWide = useMediaQuery(`(min-width: ${WIDE_BP}px)`);
  const treePhotos = useMemo(
    () =>
      selectTreePhotos(
        STATIC_PHOTOS,
        PHOTO_BY_DAY,
        day.key,
        day.seed,
        isWide ? TREE_FINALE.maxPhotos : TREE_FINALE.compactPhotos
      ),
    [day.key, day.seed, isWide]
  );

  const { canvasRef, resize, measure, reset } = useBackgroundCanvas({
    prefersReduced,
    sceneRef,
    season: 'winter',
    seed: day.seed,
    holidayAccent: holiday?.accent
  });
  useBodyLive(runId);

  const title = holiday?.heading?.title ?? theme.title;
  const sub = holiday?.heading?.sub ?? theme.sub;

  useLayoutEffect(() => {
    if (active) {
      setPageTitle(isPinned ? [title, day.key] : [title, sub]);
    }
  }, [active, day, isPinned, title, sub]);

  const goNext = useCallback(() => {
    setStepDir('next');
    setAutoPaused(false);
    if (actIndex >= totalActs - 1) {
      // 末幕之后不再直接循环回第一幕，而是进入全屏终章
      setFinaleOpen(true);
    } else {
      setActIndex(actIndex + 1);
    }
  }, [actIndex, totalActs]);

  const goPrev = useCallback(() => {
    if (actIndex <= 0) return;
    setStepDir('prev');
    setAutoPaused(false);
    setActIndex((index) => Math.max(0, index - 1));
  }, [actIndex]);

  const goToAct = useCallback(
    (index: number) => {
      if (index === safeIndex) return;
      setStepDir(index > safeIndex ? 'next' : 'prev');
      setAutoPaused(false);
      setActIndex(index);
    },
    [safeIndex]
  );

  const handleReplay = useCallback(() => {
    onReplay?.();
    setRunId((n) => n + 1);
    setActIndex(0);
    setWave(0);
    setStepDir('none');
    setFinaleOpen(false);
    setAutoPaused(false);
    reset();
  }, [onReplay, reset]);

  /** 终章「回到故事」：回到第 8 幕并暂停自动播放，焦点交还给终章按钮 */
  const closeFinale = useCallback(() => {
    closeFocusRef.current = true;
    setFinaleOpen(false);
    setAutoPaused(true);
  }, []);

  /** 终章「再看一遍」：回到第 1 幕、换一批照片并恢复自动播放 */
  const replayAll = useCallback(() => {
    onReplay?.();
    setRunId((n) => n + 1);
    setActIndex(0);
    setWave((n) => n + 1);
    setStepDir('none');
    setFinaleOpen(false);
    setAutoPaused(false);
    closeFocusRef.current = true;
    reset();
  }, [onReplay, reset]);

  // 自动推进：每幕停留 actMs 后翻到下一幕；终章打开 / 从终章返回暂停 / 标签页隐藏时停止
  useEffect(() => {
    if (prefersReduced || isEmptyDay || finaleOpen || autoPaused) return;
    const timer = window.setTimeout(() => {
      if (!document.hidden) goNext();
    }, STORY.actMs);
    return () => window.clearTimeout(timer);
  }, [goNext, prefersReduced, isEmptyDay, runId, timerTick, finaleOpen, autoPaused]);

  // 标签页可见性变化：隐藏时暂停进度条，回到前台时重置计时与进度
  useEffect(() => {
    const onVisibility = () => {
      const hidden = document.hidden;
      setPageHidden(hidden);
      if (!hidden) setTimerTick((n) => n + 1);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // 键盘左右键：只在当前活动页面且未进入终章时生效（终章自己的键盘处理在 FinaleTree 内）
  useEffect(() => {
    if (!active || isEmptyDay || finaleOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        goNext();
      } else if (event.key === 'ArrowLeft' && actIndex > 0) {
        event.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, actIndex, goNext, goPrev, isEmptyDay, finaleOpen]);

  // 从终章回到故事（返回 / 再看一遍）后，把焦点交给重新挂载的下一幕按钮
  useEffect(() => {
    if (finaleOpen || !closeFocusRef.current) return;
    closeFocusRef.current = false;
    const frame = window.requestAnimationFrame(() => {
      nextButtonRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [finaleOpen]);

  // 换幕后重测地平线与顶星光环（Canvas 本身跨幕持续存在）；
  // 顶星 pop 入场有延迟，1.3s 后再测一次，让光环对准顶星实际位置
  useEffect(() => {
    measure();
    const timer = window.setTimeout(measure, 1300);
    return () => window.clearTimeout(timer);
  }, [measure, safeIndex, wave, runId, day.key]);

  // 字体就绪后重测一次（加载失败也照样量）
  useEffect(() => {
    const fonts = document.fonts;
    if (!fonts || !fonts.ready) return;
    let cancelled = false;
    const settle = () => {
      if (cancelled) return;
      measure();
    };
    fonts.ready.then(settle, settle);
    return () => {
      cancelled = true;
    };
  }, [measure]);

  // resize：防抖后重算画布尺寸、粒子与地平线
  useEffect(() => {
    let timer = 0;
    const handleResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        resize();
      }, RESIZE_DEBOUNCE_MS);
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
    };
  }, [resize]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === 'mouse') return;
    swipeRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const start = swipeRef.current;
    swipeRef.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < STORY.swipePx || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0) {
      goNext();
    } else if (actIndex > 0) {
      goPrev();
    }
  };

  const handlePointerCancel = () => {
    swipeRef.current = null;
  };

  const footer = (
    <Footer
      footRef={footRef}
      dayKey={day.key}
      isPinned={isPinned}
      realCount={hasReal ? pool.length : 0}
      shownCount={plan.distinctPhotos}
      prevPhoto={prevPhoto}
      nextPhoto={nextPhoto}
      photoIndex={photoIndex}
      photoTotal={PHOTO_DAY_LIST.length}
      story
    />
  );

  if (isEmptyDay) {
    return (
      <>
        <BackgroundCanvas canvasRef={canvasRef} />
        <Masthead headRef={headRef} day={day} theme={theme} anim={anim} />
        <EmptyDay dayKey={day.key} />
        {footer}
      </>
    );
  }

  if (finaleOpen) {
    return (
      <FinaleTree
        day={day}
        photos={treePhotos}
        onClose={closeFinale}
        onReplayAll={replayAll}
      />
    );
  }

  return (
    <>
      <BackgroundCanvas canvasRef={canvasRef} />
      <FestiveEdges seed={day.seed} />
      <WingDecor season="winter" seed={day.seed} variant="story" />
      <Masthead headRef={headRef} day={day} theme={theme} anim={anim} />
      <main
        className="stage stage--story"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        <section
          className={`story${hasLunar ? ' story--lunar' : ''}`}
          aria-label="冬季圣诞故事"
          style={cssVars({
            '--story-act': `${STORY.enterMs}ms`,
            '--story-dur': `${STORY.actMs}ms`
          })}
        >
          <div className="story__spread">
            {/* 左栏只保留图标轨道与当前幕倒计时环，文字留给读屏（aria-label / title） */}
            <nav className="story__rail story__rail--acts" aria-label="故事章节目录">
              <ol className="story__acts">
                {plan.acts.map((item, index) => {
                  const active = index === safeIndex;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="story__act"
                        aria-label={item.label}
                        title={item.label}
                        aria-current={active ? 'step' : undefined}
                        onClick={() => goToAct(index)}
                      >
                        <span className="story__act-ring" aria-hidden="true">
                          <svg viewBox="0 0 44 44">
                            <circle className="story__act-ring-bg" cx="22" cy="22" r="20" />
                            {active && !prefersReduced && (
                              <circle
                                key={`${runId}-${wave}-${item.id}-${timerTick}`}
                                className={`story__act-ring-fill${pageHidden ? ' is-paused' : ''}`}
                                cx="22"
                                cy="22"
                                r="20"
                              />
                            )}
                          </svg>
                        </span>
                        <ActGlyph index={index} />
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>

            <div className={`story__center${showWish ? ' has-wish' : ''}`}>
              {/* 桌面端中央常驻舞台背景：微点阵 + 呼吸暖光 + 星环雪轨（不随切幕重挂载） */}
              <div className="story__backdrop" aria-hidden="true">
                <svg className="story__orbit" viewBox="0 0 560 560" fill="none" focusable="false">
                  <circle
                    className="story__orbit-path"
                    cx={ORBIT_CENTER}
                    cy={ORBIT_CENTER}
                    r={ORBIT_RADIUS}
                  />
                  <circle
                    className="story__orbit-path story__orbit-path--inner"
                    cx={ORBIT_CENTER}
                    cy={ORBIT_CENTER}
                    r={ORBIT_RADIUS - 14}
                  />
                  <g className="story__orbit-ring">
                    {ORBIT_NODES.map((node, index) => {
                      const rad = (node.angle * Math.PI) / 180;
                      return (
                        <g
                          key={index}
                          className={`story__orbit-node is-${node.tone}`}
                          transform={`translate(${(ORBIT_CENTER + Math.cos(rad) * ORBIT_RADIUS).toFixed(1)} ${(ORBIT_CENTER + Math.sin(rad) * ORBIT_RADIUS).toFixed(1)})`}
                          style={cssVars({ '--orbit-delay': `${node.delay}s` })}
                        >
                          {node.kind === 'dot' ? (
                            <circle r={node.size} fill="currentColor" />
                          ) : (
                            <path
                              d={orbitNodePath(node.kind, node.size)}
                              stroke="currentColor"
                              strokeWidth="1"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              fill={node.kind === 'spark' ? 'currentColor' : 'none'}
                            />
                          )}
                        </g>
                      );
                    })}
                  </g>
                </svg>
              </div>
              <div className="story__view" data-dir={stepDir} key={`${runId}-${wave}-${act.id}`}>
                <div className="story__scene">
                  <span className="story__aura" aria-hidden="true" />
                  <SeasonScene
                    svgRef={sceneRef}
                    season="winter"
                    scene={act.scene}
                    anim={anim}
                    photos={act.photos}
                  />
                  <span
                    className="story__sparkles"
                    key={`${runId}-${wave}-${act.id}`}
                    aria-hidden="true"
                  >
                    {ACT_SPARKS.map((spark, index) => (
                      <i
                        key={index}
                        style={cssVars({
                          '--spark-x': `${spark.x}px`,
                          '--spark-y': `${spark.y}px`,
                          '--spark-delay': `${spark.delay}s`,
                          '--spark-size': `${spark.size}px`
                        })}
                      />
                    ))}
                  </span>
                </div>
                <div className="story__copy">
                  <p className="story__label">
                    <span className="story__label-text">{act.label}</span>
                  </p>
                  <p className="story__line">{act.narration}</p>
                  {showWish && <p className="story__wish">{plan.wish}</p>}
                </div>
              </div>
              <nav className="story__nav" aria-label="故事分幕">
                <button
                  type="button"
                  className="story__arrow"
                  onClick={goPrev}
                  disabled={actIndex === 0}
                  aria-label="上一幕"
                >
                  <svg className="story__icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M14.5 6.5L9 12l5.5 5.5" />
                  </svg>
                </button>
                <div className="story__steps">
                  <div className="story__dots" role="group" aria-label="选择幕">
                    {plan.acts.map((item, index) => (
                      <button
                        key={item.id}
                        type="button"
                        className="story__dot"
                        aria-label={`第 ${index + 1} 幕 · ${item.label.split(' · ')[1] ?? item.label}`}
                        aria-current={index === safeIndex ? 'step' : undefined}
                        onClick={() => goToAct(index)}
                      />
                    ))}
                  </div>
                  {!prefersReduced && (
                    <span className="story__progress" aria-hidden="true">
                      <span
                        key={`${runId}-${wave}-${act.id}-${timerTick}`}
                        className={`story__progress-fill${pageHidden ? ' is-paused' : ''}`}
                      />
                    </span>
                  )}
                </div>
                <button
                  ref={nextButtonRef}
                  type="button"
                  className="story__arrow"
                  onClick={goNext}
                  aria-label={isLast ? '点亮圣诞树，进入终章' : '下一幕'}
                  title={isLast ? '点亮圣诞树 · 终章' : undefined}
                >
                  <svg className="story__icon" viewBox="0 0 24 24" aria-hidden="true">
                    {isLast ? (
                      <>
                        <path d="M12 3.6l1.6 4.5 4.5 1.6-4.5 1.6L12 15.8l-1.6-4.5-4.5-1.6 4.5-1.6L12 3.6Z" />
                        <path d="M17.6 15.4l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8.8-2.1Z" />
                      </>
                    ) : (
                      <path d="M9.5 6.5L15 12l-5.5 5.5" />
                    )}
                  </svg>
                </button>
              </nav>
            </div>

            <aside className="story__rail story__rail--photos" aria-hidden="true">
              <p className="story__rail-title">这一幕的照片</p>
              <p className="story__rail-meta">{act.label}</p>
              <div className="story__snaps" key={`${runId}-${wave}-${act.id}`}>
                {actPhotos.length > 0 ? (
                  actPhotos.map((src, index) => (
                    <figure
                      key={`${index}-${src}`}
                      className="story__snap"
                      style={cssVars({
                        '--snap-tilt': `${((day.seed + index * 53) % 7) - 3}deg`
                      })}
                    >
                      <img src={src} alt="" loading="lazy" />
                      <figcaption>{String(index + 1).padStart(2, '0')}</figcaption>
                    </figure>
                  ))
                ) : (
                  <div className="story__snap-empty">
                    <svg viewBox="-12 -12 24 24" aria-hidden="true">
                      <path d={snowflakePath(0, 0, 7)} />
                    </svg>
                    <span>相册里还没有照片</span>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </section>
      </main>
      {footer}
      <ReplayButton onReplay={handleReplay} />
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {`第 ${safeIndex + 1} 幕，共 ${totalActs} 幕 · ${act.label}`}
      </div>
    </>
  );
}
