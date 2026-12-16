import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { SEASONS } from '../config';
import { dayInfo, pad2 } from '../lib/calendar';
import { applySurfaceTheme, setPageTitle, themeForMonth } from '../lib/pageTheme';
import {
  buildTimeline,
  countTimelineBySeason,
  filterTimeline,
  timelinePhotos
} from '../lib/timeline';
import type { TimelineEntry, TimelineFilter } from '../lib/timeline';
import { cssVars } from '../lib/styles';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { PhotoLightbox } from './PhotoLightbox';
import { ScrollProgress } from './ScrollProgress';

interface Props {
  /** 是否为当前活动页面：只有活动页可以写页签标题 */
  active: boolean;
  pageRef: RefObject<HTMLDivElement | null>;
}

const FILTERS: ReadonlyArray<{ key: TimelineFilter; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'spring', label: '春' },
  { key: 'summer', label: '夏' },
  { key: 'autumn', label: '秋' },
  { key: 'winter', label: '冬' }
];

/** 时光轴：全部照片按年月铺开，支持季节筛选、滚动显现与灯箱预览 */
export function TimelinePage({ active, pageRef }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const today = useMemo(() => dayInfo(), []);
  const prefersReduced = useReducedMotion();
  const [filter, setFilter] = useState<TimelineFilter>('all');
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  const allGroups = useMemo(() => buildTimeline(), []);
  const counts = useMemo(() => countTimelineBySeason(allGroups), [allGroups]);
  const groups = useMemo(() => filterTimeline(allGroups, filter), [allGroups, filter]);
  const entries = useMemo(() => timelinePhotos(groups), [groups]);
  const positions = useMemo(
    () => new Map<string, number>(entries.map((entry, index) => [entry.src, index])),
    [entries]
  );
  const hasPhotos = counts.all > 0;
  const monthCount = useMemo(
    () => allGroups.filter((group) => group.key !== 'undated').length,
    [allGroups]
  );
  const undatedCount = useMemo(
    () => allGroups.find((group) => group.key === 'undated')?.entries.length ?? 0,
    [allGroups]
  );

  // 页面主题跟随当天季节；页签标题只在活动页写入
  useLayoutEffect(() => {
    const page = rootRef.current?.closest<HTMLElement>('.page') ?? pageRef.current;
    if (page) applySurfaceTheme(page, themeForMonth(today.year, today.month, today));
    if (active) setPageTitle(['时光轴']);
  }, [active, pageRef, today]);

  // 滚动显现：卡片进入视口后加 is-visible；减少动效时直接显示
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const cards = root.querySelectorAll<HTMLElement>('[data-reveal]');
    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      cards.forEach((card) => card.classList.add('is-visible'));
      return;
    }
    const scroller = root.closest<HTMLElement>('.page');
    const observer = new IntersectionObserver(
      (records) => {
        records.forEach((record) => {
          if (!record.isIntersecting) return;
          record.target.classList.add('is-visible');
          observer.unobserve(record.target);
        });
      },
      {
        root: scroller,
        rootMargin: '0px 0px -6% 0px',
        threshold: 0.06
      }
    );
    cards.forEach((card) => {
      card.classList.remove('is-visible');
      observer.observe(card);
    });
    return () => observer.disconnect();
  }, [filter, groups, prefersReduced]);

  const chooseFilter = (next: TimelineFilter) => {
    if (next === filter) return;
    setLightboxSrc(null);
    setFilter(next);
    rootRef.current?.closest<HTMLElement>('.page')?.scrollTo({
      top: 0,
      behavior: prefersReduced ? 'auto' : 'smooth'
    });
  };

  const stepLightbox = useCallback(
    (delta: 1 | -1) => {
      setLightboxSrc((current) => {
        if (!current || entries.length === 0) return current;
        const index = entries.findIndex((entry) => entry.src === current);
        if (index < 0) return current;
        return entries[(index + delta + entries.length) % entries.length].src;
      });
    },
    [entries]
  );

  const lightboxEntry: TimelineEntry | null = useMemo(() => {
    if (!lightboxSrc) return null;
    return entries.find((entry) => entry.src === lightboxSrc) ?? null;
  }, [entries, lightboxSrc]);
  const lightboxIndex = lightboxEntry ? positions.get(lightboxEntry.src) ?? 0 : 0;

  return (
    <div className="timeline" ref={rootRef}>
      <ScrollProgress />
      <header className="timeline__head">
        <a className="timeline__back" href="#/">
          ← 回到相册
        </a>
        <h1 tabIndex={-1}>时光轴</h1>
        <p className="timeline__sub">把四季的照片，按时间慢慢铺开</p>
        <p className="timeline__stat">
          {hasPhotos
            ? `共 ${counts.all} 张照片 · ${monthCount} 个月份${undatedCount > 0 ? ` · ${undatedCount} 张未定日期` : ''}`
            : '相册里还没有照片'}
        </p>
        <nav className="timeline__nav" aria-label="相册导航">
          <a href="#/days">月历</a>
          <a href="#/year">年度</a>
          <a href="#/scenes">四季图鉴</a>
          <a href="#/wish">祝福卡</a>
          <a href="#/upload">整理相册</a>
          <a href="#/about">关于</a>
        </nav>
        {hasPhotos && (
          <div className="timeline__filters" role="group" aria-label="按季节筛选">
            {FILTERS.map((item) => {
              const activeChip = item.key === filter;
              const count = counts[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  className={`timeline__chip${activeChip ? ' is-active' : ''}`}
                  aria-pressed={activeChip}
                  disabled={item.key !== 'all' && count === 0}
                  onClick={() => chooseFilter(item.key)}
                >
                  {item.label}
                  <span>{count}</span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      {entries.length === 0 ? (
        <div className="empty timeline__empty">
          <p className="empty__title">
            {hasPhotos ? '这个季节还没有留下照片' : '相册里还没有照片'}
          </p>
          <p className="empty__hint">
            {hasPhotos
              ? '换一个季节看看，或把新照片放进相册。'
              : '把图片放进 public/photos/，或打开整理相册上传，再来这里看时光慢慢铺开。'}
          </p>
          <div className="empty__actions">
            {hasPhotos && (
              <button type="button" className="timeline__empty-btn" onClick={() => chooseFilter('all')}>
                看看全部
              </button>
            )}
            <a href="#/upload">整理相册</a>
            <a href="#/days">回到月历</a>
          </div>
        </div>
      ) : (
        <div className="timeline__groups" key={filter}>
          {groups.map((group) => (
            <section
              key={group.key}
              className="timeline__group"
              aria-label={group.title}
            >
              <header className="timeline__month">
                <h2>{group.title}</h2>
                <p>
                  {group.season
                    ? `${SEASONS[group.season].name} · ${SEASONS[group.season].en} · ${group.entries.length} 张`
                    : `没有可识别的拍摄日期 · ${group.entries.length} 张`}
                </p>
              </header>
              <div className="timeline__grid">
                {group.entries.map((entry, index) => (
                  <button
                    key={entry.src}
                    type="button"
                    className="tl-card"
                    data-reveal
                    style={cssVars({
                      '--reveal-delay': `${Math.min(index, 5) * 55}ms`
                    })}
                    aria-label={`${entry.day ? `${group.month} 月 ${entry.day} 日` : '日期未知'}${entry.holiday ? `，${entry.holiday}` : ''}，查看大图`}
                    onClick={() => setLightboxSrc(entry.src)}
                  >
                    <span className="tl-card__photo">
                      <img src={entry.src} alt="" loading="lazy" />
                    </span>
                    <span className="tl-card__meta">
                      <span className="tl-card__date">
                        {entry.day ? `${pad2(entry.day)} 日` : '日期未知'}
                      </span>
                      {entry.weekday && <span className="tl-card__week">{entry.weekday}</span>}
                      {entry.holiday && <span className="tl-card__holiday">{entry.holiday}</span>}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {lightboxEntry && (
        <PhotoLightbox
          entry={lightboxEntry}
          index={lightboxIndex}
          total={entries.length}
          onClose={() => setLightboxSrc(null)}
          onPrev={() => stepLightbox(-1)}
          onNext={() => stepLightbox(1)}
        />
      )}
    </div>
  );
}
