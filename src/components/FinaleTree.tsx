import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dayInfo, formatDay, parseDayKey } from '../lib/calendar';
import { PHOTO_META } from '../lib/photos';
import { hashSeed, mulberry32 } from '../lib/random';
import { starPath } from '../lib/sceneKit';
import { cssVars } from '../lib/styles';
import { buildTreeLights, TREE_STAGE, TREE_TIERS } from '../lib/treeFinale';
import type { TreePhotoSpot } from '../lib/treeFinale';
import type { DayInfo } from '../types';

interface Props {
  day: DayInfo;
  photos: string[];
  spots: TreePhotoSpot[];
  /** 返回故事第 8 幕（父级暂停自动播放并从终章按钮接收焦点） */
  onClose: () => void;
  /** 回到第 1 幕并换一批照片 */
  onReplayAll: () => void;
}

interface PhotoLabel {
  aria: string;
  alt: string;
  caption: string;
}

const FOLIAGE = [
  { top: 126, hem: 250, half: 92 },
  { top: 188, hem: 350, half: 165 },
  { top: 252, hem: 452, half: 238 },
  { top: 318, hem: 558, half: 302 },
  { top: 388, hem: 666, half: 355 },
  { top: 458, hem: 780, half: 396 }
] as const;

function tierPath(top: number, hem: number, half: number): string {
  const h = hem - top;
  return [
    `M500 ${top}`,
    `C${(500 - half * 0.18).toFixed(1)} ${(top + h * 0.28).toFixed(1)} ${(500 - half * 0.62).toFixed(1)} ${(top + h * 0.62).toFixed(1)} ${500 - half} ${hem}`,
    `Q${(500 - half * 0.52).toFixed(1)} ${hem - 30} 500 ${hem - 10}`,
    `Q${(500 + half * 0.52).toFixed(1)} ${hem - 30} ${500 + half} ${hem}`,
    `C${(500 + half * 0.62).toFixed(1)} ${(top + h * 0.62).toFixed(1)} ${(500 + half * 0.18).toFixed(1)} ${(top + h * 0.28).toFixed(1)} 500 ${top}Z`
  ].join('');
}

function boughPath(top: number, hem: number, half: number, side: -1 | 1): string {
  const h = hem - top;
  const s = side;
  return `M500 ${(top + h * 0.26).toFixed(1)}Q${(500 + s * half * 0.28).toFixed(1)} ${(top + h * 0.72).toFixed(1)} ${(500 + s * half * 0.82).toFixed(1)} ${hem - 22}`;
}

const TIER_SHAPES = FOLIAGE.map((tier, index) => ({
  ...tier,
  index,
  fill: tierPath(tier.top, tier.hem, tier.half),
  left: boughPath(tier.top, tier.hem, tier.half, -1),
  right: boughPath(tier.top, tier.hem, tier.half, 1)
}));

const LIGHT_SWAGS = TREE_TIERS.map((tier) => {
  const y0 = tier.y - 22;
  const reach = tier.half * 0.94;
  return `M${(500 - reach).toFixed(1)} ${y0}Q500 ${y0 + 52} ${(500 + reach).toFixed(1)} ${y0}`;
});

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

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * 冬季故事终章：全屏夜色圣诞树，树上挂整本相册里选出的 15–30 张照片。
 * 整页只渲染这一层，没有底层页面需要做焦点陷阱；打开单张照片时再用
 * aria-modal + Tab 循环把焦点留在查看层里。
 */
export function FinaleTree({ day, photos, spots, onClose, onReplayAll }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const viewerOpen = selected !== null;

  const titleRef = useRef<HTMLHeadingElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const photoRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const labels = useMemo(() => photoLabels(photos), [photos]);
  const lights = useMemo(() => buildTreeLights(day.seed), [day.seed]);

  const ornaments = useMemo(() => {
    const rng = mulberry32(hashSeed(day.seed ^ 0x0c0ffee));
    const tones = ['gold', 'berry', 'ivory'] as const;
    return TREE_TIERS.flatMap((tier, tierIndex) => {
      const count = 4 + tierIndex;
      return Array.from({ length: count }, (_, index) => {
        const u = ((index + 0.5) / count) * 2 - 1;
        return {
          x: round2(500 + u * tier.half * 0.94),
          y: round2(tier.y - 4 + Math.abs(u) * 34 + (rng() - 0.5) * 10),
          r: round2(3.2 + rng() * 3),
          tone: tones[Math.floor(rng() * tones.length)]
        };
      });
    });
  }, [day.seed]);

  const sky = useMemo(() => {
    const rng = mulberry32(hashSeed(day.seed ^ 0x5c0f1e));
    const stars = Array.from({ length: 26 }, () => ({
      left: round2(4 + rng() * 92),
      top: round2(5 + rng() * 78),
      size: round2(1 + rng() * 1.8),
      delay: round2(-rng() * 4),
      dur: round2(3.2 + rng() * 3.2)
    }));
    const flakes = Array.from({ length: 26 }, () => ({
      left: round2(rng() * 100),
      size: round2(2 + rng() * 3.4),
      drift: round2((rng() - 0.5) * 10),
      delay: round2(-rng() * 16),
      dur: round2(11 + rng() * 9)
    }));
    return { stars, flakes };
  }, [day.seed]);

  // 进入终章：把焦点交给标题，而不是停留在已经卸载的旧按钮上
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      titleRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const closeViewer = useCallback(() => {
    setSelected(null);
    const trigger = triggerRef.current;
    window.requestAnimationFrame(() => trigger?.focus({ preventScroll: true }));
  }, []);

  const openViewer = (index: number) => {
    triggerRef.current = photoRefs.current[index] ?? null;
    setSelected(index);
  };

  const stepViewer = useCallback(
    (delta: number) => {
      setSelected((prev) => {
        if (prev === null || photos.length === 0) return prev;
        return (prev + delta + photos.length) % photos.length;
      });
    },
    [photos.length]
  );

  // 终章级键盘：查看层打开时左右翻图、Esc 关查看层；否则左键 / Esc 回故事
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

  // 照片查看层：打开时聚焦关闭按钮并循环 Tab；点击遮罩关闭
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

  const count = photos.length;
  const subtitle =
    count > 0
      ? `${count} 张照片，${count} 盏灯。每一张，都是今年最想留住的光。`
      : '树上还空着。等相册里添了照片，这里就会亮起来。';
  const current = selected !== null ? labels[selected] : null;
  const currentSrc = selected !== null ? photos[selected] : null;

  return (
    <div className="finale" role="region" aria-label="终章：满树星光">
      <div className="finale__sky" aria-hidden="true">
        {sky.stars.map((star, index) => (
          <i
            key={index}
            className="finale__sky-star"
            style={cssVars({
              '--sky-x': `${star.left}%`,
              '--sky-y': `${star.top}%`,
              '--sky-size': `${star.size}px`,
              '--sky-delay': `${star.delay}s`,
              '--sky-dur': `${star.dur}s`
            })}
          />
        ))}
      </div>
      <div className="finale__glow" aria-hidden="true" />
      <div className="finale__flakes" aria-hidden="true">
        {sky.flakes.map((flake, index) => (
          <i
            key={index}
            className="finale__flake"
            style={cssVars({
              '--flake-x': `${flake.left}%`,
              '--flake-size': `${flake.size}px`,
              '--flake-drift': `${flake.drift}vw`,
              '--flake-delay': `${flake.delay}s`,
              '--flake-dur': `${flake.dur}s`
            })}
          />
        ))}
      </div>

      <div className="finale__inner" inert={viewerOpen || undefined}>
        <header className="finale__head">
          <p className="finale__eyebrow">
            <span>终章</span>THE FINALE
          </p>
          <h2 ref={titleRef} tabIndex={-1} className="finale__title">
            满树星光
          </h2>
          <p className="finale__sub">{subtitle}</p>
        </header>

        <div className="finale__body">
          <div className="finale__stage">
            <svg
              className="finale__tree"
              viewBox={`0 0 ${TREE_STAGE.width} ${TREE_STAGE.height}`}
              fill="none"
              aria-hidden="true"
              focusable="false"
            >
              <defs>
                <radialGradient id="finaleStarGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ffe6ae" stopOpacity=".55" />
                  <stop offset="45%" stopColor="#e5bd76" stopOpacity=".2" />
                  <stop offset="100%" stopColor="#e5bd76" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="finaleBoughA" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2c5a46" />
                  <stop offset="100%" stopColor="#1a3a2d" />
                </linearGradient>
                <linearGradient id="finaleBoughB" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#326550" />
                  <stop offset="100%" stopColor="#1f4334" />
                </linearGradient>
                <linearGradient id="finaleRibbon" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#d9b77d" />
                  <stop offset="100%" stopColor="#a97f48" />
                </linearGradient>
              </defs>

              {/* 雪地与树干 */}
              <ellipse className="finale__ground" cx="500" cy="812" rx="424" ry="34" />
              <path
                className="finale__ground-line"
                d="M96 812C230 792 348 798 500 801C652 798 770 792 904 812"
              />
              <path className="finale__trunk" d="M470 690C474 742 464 786 452 808L548 808C534 786 526 742 530 690Z" />

              {/* 礼物：最底层装饰，部分被底层照片遮住 */}
              <g className="finale__gifts">
                <g transform="translate(296 742)">
                  <rect className="finale__gift finale__gift--paper" x="0" y="12" width="68" height="56" rx="2" />
                  <rect className="finale__gift finale__gift--paper" x="-5" y="2" width="78" height="16" rx="2" />
                  <rect x="29" y="2" width="9" height="66" fill="url(#finaleRibbon)" opacity=".9" />
                  <path d="M33 3C20-12 4 0 31 5C56-5 48-14 34 4" className="finale__gift-bow" />
                </g>
                <g transform="translate(642 750)">
                  <rect className="finale__gift finale__gift--pine" x="0" y="10" width="54" height="48" rx="2" />
                  <rect className="finale__gift finale__gift--pine" x="-4" y="0" width="62" height="14" rx="2" />
                  <rect x="22" y="0" width="8" height="58" fill="url(#finaleRibbon)" opacity=".9" />
                  <path d="M26 1C15-11 3 0 24 4C44-4 38-12 27 3" className="finale__gift-bow" />
                </g>
                <g transform="translate(430 772)">
                  <rect className="finale__gift finale__gift--berry" x="0" y="8" width="40" height="34" rx="2" />
                  <rect className="finale__gift finale__gift--berry" x="-3" y="0" width="46" height="10" rx="2" />
                  <rect x="17" y="0" width="6" height="42" fill="url(#finaleRibbon)" opacity=".9" />
                </g>
              </g>

              {/* 六层松枝：从下往上叠，每层下缘是弧形裙摆 */}
              <g className="finale__boughs">
                {TIER_SHAPES.slice()
                  .reverse()
                  .map((tier) => (
                    <g key={tier.index} className="finale__tier">
                      <path
                        className="finale__tier-fill"
                        d={tier.fill}
                        fill={tier.index % 2 === 0 ? 'url(#finaleBoughA)' : 'url(#finaleBoughB)'}
                      />
                      <path className="finale__tier-line" d={tier.fill} />
                      <path className="finale__tier-vein" d={tier.left} />
                      <path className="finale__tier-vein" d={tier.right} />
                    </g>
                  ))}
              </g>

              {/* 松枝彩球：细线悬在枝下，藏在照片后面 */}
              <g className="finale__baubles">
                {ornaments.map((bauble, index) => (
                  <g key={index} className={`finale__bauble is-${bauble.tone}`}>
                    <line x1={bauble.x} y1={bauble.y - 14} x2={bauble.x} y2={bauble.y - bauble.r} />
                    <circle cx={bauble.x} cy={bauble.y} r={bauble.r} />
                    <circle cx={bauble.x - bauble.r * 0.28} cy={bauble.y - bauble.r * 0.28} r={bauble.r * 0.22} />
                  </g>
                ))}
              </g>

              {/* 暖灯串：每层一条下垂弧线，灯泡错峰呼吸 */}
              <g className="finale__string-lights">
                {LIGHT_SWAGS.map((d, index) => (
                  <path key={index} className="finale__light-cord" d={d} />
                ))}
                {lights.map((light, index) => (
                  <circle
                    key={index}
                    className="finale__bulb"
                    cx={light.x}
                    cy={light.y}
                    r={light.size * 2.4}
                    style={cssVars({ '--bulb-delay': `${light.delay}s` })}
                  />
                ))}
                {lights.map((light, index) => (
                  <circle
                    key={`core-${index}`}
                    className="finale__bulb-core"
                    cx={light.x}
                    cy={light.y}
                    r={light.size * 0.9}
                    style={cssVars({ '--bulb-delay': `${light.delay}s` })}
                  />
                ))}
              </g>

              {/* 顶星与光环 */}
              <g className="finale__star" transform="translate(500 84)">
                <circle className="finale__star-halo" r="78" fill="url(#finaleStarGlow)" />
                <circle className="finale__star-halo finale__star-halo--mid" r="42" />
                <path className="finale__star-shape" d={starPath(0, 0, 34, 14, 5)} />
                <path
                  className="finale__star-rays"
                  d="M0-48V-40M0 40V48M-48 0H-40M40 0H48M-34-34l6 6M28 28l6 6M34-34l-6 6M-28 28l-6 6"
                />
              </g>
            </svg>

            {count > 0 && (
              <div className="finale__photos">
                {photos.map((src, index) => {
                  const spot = spots[index];
                  if (!spot) return null;
                  const label = labels[index];
                  return (
                    <button
                      key={`${index}-${src}`}
                      ref={(element) => {
                        photoRefs.current[index] = element;
                      }}
                      type="button"
                      className="finale__photo"
                      onClick={() => openViewer(index)}
                      aria-label={label.aria}
                      title={label.caption}
                      style={cssVars({
                        '--spot-x': `${(spot.x / TREE_STAGE.width) * 100}%`,
                        '--spot-top': `${((spot.y - spot.ribbon) / TREE_STAGE.height) * 100}%`,
                        '--spot-w': `${(spot.width / TREE_STAGE.width) * 100}%`,
                        '--spot-ribbon': String(spot.ribbon),
                        '--spot-tilt': `${spot.tilt}deg`,
                        '--spot-delay': `${spot.delay}s`,
                        '--spot-tier': String(spot.tier),
                        '--sway-dur': `${round2(6 + (index % 5) * 0.6)}s`
                      })}
                    >
                      <span className="finale__pendulum">
                        <span className="finale__ribbon" aria-hidden="true" />
                        <span className="finale__card">
                          <img src={src} alt="" loading="lazy" decoding="async" />
                          <span className="finale__no" aria-hidden="true">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {count === 0 && (
              <div className="finale__empty">
                <p>相册里还没有照片</p>
                <a href="#/upload">去整理相册</a>
              </div>
            )}
          </div>
        </div>

        <footer className="finale__foot">
          <div className="finale__actions">
            <button type="button" className="finale__btn finale__btn--primary" onClick={onReplayAll}>
              再看一遍
            </button>
            <button type="button" className="finale__btn" onClick={onClose}>
              回到故事
            </button>
          </div>
          <p className="finale__hint">
            {count > 0 ? '点一张照片细看 · Esc 回到故事' : 'Esc 回到故事'}
          </p>
        </footer>

        <div className="sr-only" aria-live="polite" aria-atomic="true">
          终章 · 满树星光，共 {count} 张照片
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
              <img src={currentSrc} alt={current.alt} decoding="async" />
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
