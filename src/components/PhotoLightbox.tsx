import { useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { SEASONS } from '../config';
import { dayInfo, formatDay, parseDayKey } from '../lib/calendar';
import type { TimelineEntry } from '../lib/timeline';

interface Props {
  entry: TimelineEntry;
  index: number;
  total: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

const SWIPE_PX = 48;

function Icon({ d }: { d: string }) {
  return (
    <svg className="lightbox__icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/**
 * 时光轴灯箱：点击卡片打开，支持键盘 Esc / ← / →、Tab 焦点循环、触摸左右滑动；
 * 打开时锁定页面滚动并把焦点交给关闭按钮，关闭后把焦点还给原来的卡片。
 */
export function PhotoLightbox({ entry, index, total, onClose, onPrev, onNext }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const swipeRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const handlersRef = useRef({ onClose, onPrev, onNext });

  // 每次渲染后同步最新回调，键盘监听只绑定一次
  useEffect(() => {
    handlersRef.current = { onClose, onPrev, onNext };
  });

  useEffect(() => {
    const root = rootRef.current;
    const previous = document.activeElement as HTMLElement | null;
    const page = root?.closest<HTMLElement>('.page');
    const prevOverflow = page?.style.overflow ?? '';
    if (page) page.style.overflow = 'hidden';
    closeRef.current?.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      const handlers = handlersRef.current;
      if (event.key === 'Escape') {
        event.preventDefault();
        handlers.onClose();
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        handlers.onPrev();
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        handlers.onNext();
        return;
      }
      if (event.key !== 'Tab' || !root) return;
      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]')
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

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (page) page.style.overflow = prevOverflow;
      previous?.focus?.({ preventScroll: true });
    };
  }, []);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') return;
    swipeRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipeRef.current;
    swipeRef.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0) onNext();
    else onPrev();
  };

  const date = entry.dayKey ? parseDayKey(entry.dayKey) : null;
  const dateText = date ? formatDay(dayInfo(date)) : '未识别拍摄日期';
  const seasonText = entry.season
    ? `${SEASONS[entry.season].name} · ${SEASONS[entry.season].en}`
    : null;

  return (
    <div
      className="lightbox"
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`照片预览，第 ${index + 1} 张，共 ${total} 张`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        swipeRef.current = null;
      }}
    >
      <div className="lightbox__panel">
        <button
          ref={closeRef}
          type="button"
          className="lightbox__close"
          aria-label="关闭大图"
          onClick={onClose}
        >
          <Icon d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
        </button>

        <div className="lightbox__stage">
          <button
            type="button"
            className="lightbox__nav lightbox__nav--prev"
            aria-label="上一张"
            onClick={onPrev}
          >
            <Icon d="M14.5 6.5L9 12l5.5 5.5" />
          </button>

          <figure className="lightbox__figure" key={entry.src}>
            <img className="lightbox__img" src={entry.src} alt="" />
            <figcaption>
              <span className="lightbox__count">
                {index + 1} / {total}
              </span>
              <span className="lightbox__date">{dateText}</span>
              {entry.holiday && <span className="lightbox__holiday">{entry.holiday}</span>}
              {seasonText && <span className="lightbox__season">{seasonText}</span>}
            </figcaption>
          </figure>

          <button
            type="button"
            className="lightbox__nav lightbox__nav--next"
            aria-label="下一张"
            onClick={onNext}
          >
            <Icon d="M9.5 6.5L15 12l-5.5 5.5" />
          </button>
        </div>

        {entry.dayKey && (
          <a className="lightbox__open" href={`#/day/${entry.dayKey}`}>
            打开这一天 →
          </a>
        )}
      </div>
    </div>
  );
}
