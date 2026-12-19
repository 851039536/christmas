import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { dayInfo, formatDay, parseDayKey } from '../lib/calendar';
import { planFinaleScene } from '../lib/finaleScene';
import { PHOTO_META } from '../lib/photos';
import { cssVars } from '../lib/styles';
import type { DayInfo } from '../types';
import { FinaleCanvas } from './FinaleCanvas';

interface Props {
  day: DayInfo;
  photos: string[];
  /** 返回故事第 8 幕（父级暂停自动播放并把焦点交还终章入口） */
  onClose: () => void;
  /** 回到第 1 幕并换一批照片 */
  onReplayAll: () => void;
}

interface PhotoLabel {
  aria: string;
  alt: string;
  caption: string;
}

function photoLabels(photos: readonly string[]): PhotoLabel[] {
  return photos.map((src, index) => {
    const raw = PHOTO_META.get(src)?.takenAt;
    const date = raw ? parseDayKey(raw.slice(0, 10)) : null;
    const dateText = date ? formatDay(dayInfo(date)) : null;
    const caption = dateText ?? '相册里的一页';
    const alt = dateText ? `拍摄于 ${dateText} 的照片` : '相册里的照片';
    return {
      aria: `查看第 ${index + 1} 张照片${dateText ? ` · ${dateText}` : ''}`,
      alt,
      caption
    };
  });
}

function readViewport(): { width: number; height: number } {
  return {
    width: Math.max(1, window.innerWidth),
    height: Math.max(1, window.innerHeight)
  };
}

/**
 * 冬季故事终章：整个视口就是一张米白纸上的淡彩松枝画。
 * 树、灯与雪由 FinaleCanvas 绘制；照片吊坠是真实的按钮，叠在同一套场景坐标上。
 */
export function FinaleTree({ day, photos, onClose, onReplayAll }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const [viewport, setViewport] = useState(readViewport);
  const [failedPhotos, setFailedPhotos] = useState<ReadonlySet<number>>(() => new Set());
  const [chromeReady, setChromeReady] = useState(false);
  const viewerOpen = selected !== null;
  const reduced = useReducedMotion();

  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const labels = useMemo(() => photoLabels(photos), [photos]);
  const plan = useMemo(
    () => planFinaleScene(day.seed, viewport.width, viewport.height, photos.length),
    [day.seed, viewport.width, viewport.height, photos.length]
  );
  const count = photos.length;

  useEffect(() => {
    setFailedPhotos(new Set());
  }, [photos]);

  // 只跟随容器尺寸：手机地址栏伸缩时不会因为外层滚动反复重建
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let frame = 0;
    const measure = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const rect = root.getBoundingClientRect();
        const next = {
          width: Math.max(1, Math.round(rect.width)),
          height: Math.max(1, Math.round(rect.height))
        };
        setViewport((previous) =>
          previous.width === next.width && previous.height === next.height ? previous : next
        );
      });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    window.addEventListener('resize', measure);
    measure();
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  // 进入终章：把焦点交给标题，而不是留在已经卸载的旧按钮上
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      titleRef.current?.focus({ preventScroll: true });
    });
    const timer = window.setTimeout(() => setChromeReady(true), reduced ? 0 : 900);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [reduced]);

  const closeViewer = useCallback(() => {
    setSelected(null);
    const trigger = triggerRef.current;
    window.requestAnimationFrame(() => trigger?.focus({ preventScroll: true }));
  }, []);

  const openViewer = (index: number, trigger: HTMLButtonElement | null) => {
    triggerRef.current = trigger;
    setSelected(index);
  };

  const stepViewer = useCallback(
    (delta: number) => {
      setSelected((previous) => {
        if (previous === null || photos.length === 0) return previous;
        return (previous + delta + photos.length) % photos.length;
      });
    },
    [photos.length]
  );

  const markFailed = useCallback((index: number) => {
    setFailedPhotos((previous) => {
      if (previous.has(index)) return previous;
      const next = new Set(previous);
      next.add(index);
      return next;
    });
  }, []);

  // 查看层打开时左右翻图、Esc 关查看层；否则左键 / Esc 回故事
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        if (selected !== null) closeViewer();
        else onClose();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (selected !== null) stepViewer(-1);
        else onClose();
      } else if (event.key === 'ArrowRight' && selected !== null) {
        event.preventDefault();
        stepViewer(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected, closeViewer, stepViewer, onClose]);

  // 查看层：打开时聚焦关闭按钮并把 Tab 留在层内
  useEffect(() => {
    if (!viewerOpen) return;
    const viewer = viewerRef.current;
    if (!viewer) return;
    closeButtonRef.current?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const focusables = Array.from(
        viewer.querySelectorAll<HTMLElement>('button:not([disabled])')
      );
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    viewer.addEventListener('keydown', onKeyDown);
    return () => viewer.removeEventListener('keydown', onKeyDown);
  }, [viewerOpen]);

  const subtitle =
    count > 0
      ? `${count} 张照片，${count} 盏灯。每一张，都是今年最想留住的光。`
      : '树已经亮起来了。等相册里添了照片，枝头就会多一枚回忆。';
  const current = selected !== null ? labels[selected] : null;
  const currentSrc = selected !== null ? photos[selected] : null;
  const currentFailed = selected !== null && failedPhotos.has(selected);

  return (
    <div
      ref={rootRef}
      className="finale"
      role="region"
      aria-label="终章：满树星光"
      data-ready={chromeReady ? 'true' : 'false'}
    >
      <FinaleCanvas plan={plan} reduced={reduced} paused={viewerOpen} />
      <div className="finale__scrim finale__scrim--top" aria-hidden="true" />
      <div className="finale__scrim finale__scrim--bottom" aria-hidden="true" />
      <div className="finale__grain" aria-hidden="true" />

      <div className="finale__inner" inert={viewerOpen || undefined}>
        <header className="finale__head">
          <p className="finale__eyebrow">
            <span>终章</span>
            <i aria-hidden="true" />
            THE FINALE
          </p>
          <h2 ref={titleRef} tabIndex={-1} className="finale__title">
            满树星光
          </h2>
          <p className="finale__sub">{subtitle}</p>
        </header>

        {count > 0 && (
          <div className="finale__lockets" role="group" aria-label="树上的相册回忆">
            {plan.photoAnchors.map((anchor, slot) => {
              const label = labels[anchor.photoIndex];
              const failed = failedPhotos.has(anchor.photoIndex);
              const src = photos[anchor.photoIndex];
              return (
                <button
                  key={`${slot}-${anchor.photoIndex}-${src}`}
                  type="button"
                  className={`finale__locket is-${anchor.tone} shape-${anchor.shape}${failed ? ' is-broken' : ''}`}
                  style={cssVars({
                    '--locket-x': `${anchor.x}px`,
                    '--locket-y': `${anchor.y}px`,
                    '--locket-w': `${anchor.width}px`,
                    '--locket-h': `${anchor.height}px`,
                    '--locket-tilt': `${anchor.tilt}deg`,
                    '--locket-delay': `${anchor.delay}s`
                  })}
                  onClick={(event) => openViewer(anchor.photoIndex, event.currentTarget)}
                  aria-label={`${label.aria}，在圣诞树上细看`}
                >
                  <span className="finale__locket-thread" aria-hidden="true" />
                  <span className="finale__locket-frame">
                    {failed ? (
                      <span className="finale__locket-missing" aria-hidden="true">
                        <i />
                        回忆
                      </span>
                    ) : (
                      <img
                        src={src}
                        alt=""
                        draggable={false}
                        decoding="async"
                        onError={() => markFailed(anchor.photoIndex)}
                      />
                    )}
                  </span>
                  <span className="finale__locket-date" aria-hidden="true">
                    {label.caption}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {plan.wishTags.length > 0 && (
          <div
            className="finale__wishTags"
            role="img"
            aria-label={`树上的祝愿：${plan.wishTags.map((tag) => tag.text).join('、')}`}
          >
            {plan.wishTags.map((tag) => (
              <span
                key={tag.text}
                className={`finale__wishTag is-${tag.tone}`}
                style={cssVars({
                  '--tag-x': `${tag.x}px`,
                  '--tag-y': `${tag.y}px`,
                  '--tag-w': `${tag.width}px`,
                  '--tag-h': `${tag.height}px`,
                  '--tag-tilt': `${tag.tilt}deg`,
                  '--tag-delay': `${tag.delay}s`
                })}
                aria-hidden="true"
              >
                <span className="finale__wishTag-thread" />
                <span className="finale__wishTag-paper">{tag.text}</span>
              </span>
            ))}
          </div>
        )}

        <button type="button" className="finale__back" onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14.5 6.5L9 12l5.5 5.5" />
          </svg>
          回到故事
        </button>

        <div className="finale__actions">
          {count > 0 ? (
            <button
              type="button"
              className="finale__action finale__action--album"
              onClick={(event) => openViewer(0, event.currentTarget)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="4" y="5.5" width="16" height="13" rx="2.5" />
                <path d="M7.5 15l3.1-3.3 2.4 2.2 1.8-1.7 2.2 2.4" />
                <circle cx="15.8" cy="9.3" r="1.05" />
              </svg>
              相册回忆
              <span className="finale__count">{String(count).padStart(2, '0')}</span>
            </button>
          ) : (
            <a className="finale__action finale__action--album" href="#/upload">
              去整理相册
            </a>
          )}
          <span className="finale__action-rule" aria-hidden="true" />
          <button type="button" className="finale__action" onClick={onReplayAll}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M19 8.5A8 8 0 1 0 20 14" />
              <path d="M19 4.5v4h-4" />
            </svg>
            再看一遍
          </button>
        </div>

        <div className="finale__blessing">
          <span className="finale__blessing-en">MERRY CHRISTMAS</span>
          <p className="finale__blessing-cn">愿有一束光，刚好落在你身上。</p>
        </div>

        <p className="finale__hint">
          {count > 0 ? '点树上的回忆细看 · Esc 回到故事' : 'Esc 回到故事'}
        </p>

        <div className="sr-only" aria-live="polite" aria-atomic="true">
          终章 · 满树星光，共 {count} 张照片，树上挂着 {plan.photoAnchors.length} 枚回忆
        </div>
      </div>

      {viewerOpen && current && currentSrc && selected !== null && (
        <div
          className="finale-viewer"
          ref={viewerRef}
          role="dialog"
          aria-modal="true"
          aria-label={`照片预览，第 ${selected + 1} 张，共 ${count} 张`}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeViewer();
          }}
        >
          <div className="finale-viewer__panel">
            <button
              ref={closeButtonRef}
              type="button"
              className="finale-viewer__close"
              onClick={closeViewer}
              aria-label="关闭照片预览"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            <figure className="finale-viewer__figure">
              {currentFailed ? (
                <div className="finale-viewer__missing" role="img" aria-label="这张照片暂时无法显示">
                  <span>这张照片暂时无法显示</span>
                  <small>它还在相册里，换一张看看吧</small>
                </div>
              ) : (
                <img
                  src={currentSrc}
                  alt={current.alt}
                  decoding="async"
                  onError={() => markFailed(selected)}
                />
              )}
              <figcaption>
                <span className="finale-viewer__index">
                  {String(selected + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
                </span>
                <span>{current.caption}</span>
              </figcaption>
            </figure>
            <div className="finale-viewer__nav">
              <button type="button" onClick={() => stepViewer(-1)} aria-label="上一张照片">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M14.5 6.5L9 12l5.5 5.5" />
                </svg>
              </button>
              <span>按 ← → 翻看 · Esc 关闭</span>
              <button type="button" onClick={() => stepViewer(1)} aria-label="下一张照片">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M9.5 6.5L15 12l-5.5 5.5" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
