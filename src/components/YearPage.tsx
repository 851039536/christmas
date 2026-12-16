import { useLayoutEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { SEASONS } from '../config';
import { dayInfo } from '../lib/calendar';
import { applySurfaceTheme, setPageTitle, themeForMonth } from '../lib/pageTheme';
import { cssVars } from '../lib/styles';
import { buildYearSummary, seasonTotals } from '../lib/year';
import type { Season } from '../types';
import { ScrollProgress } from './ScrollProgress';

interface Props {
  /** #/year/2026 指定年份；为空时跟随今天所在年份 */
  year?: number | undefined;
  /** 是否为当前活动页面：只有活动页可以写页签标题 */
  active: boolean;
  pageRef: RefObject<HTMLDivElement | null>;
}

const SEASON_ORDER: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];

/** 年度概览：十二个月的热度格、季节分布条与年度统计，点月份进入月历 */
export function YearPage({ year, active, pageRef }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const today = useMemo(() => dayInfo(), []);
  const displayYear = year ?? today.year;
  const summary = useMemo(() => buildYearSummary(displayYear), [displayYear]);
  const seasons = useMemo(() => seasonTotals(summary), [summary]);
  const seasonMax = Math.max(1, ...SEASON_ORDER.map((season) => seasons[season]));

  // 页面主题跟随今天的季节；页签标题只在活动页写入
  useLayoutEffect(() => {
    const page = rootRef.current?.closest<HTMLElement>('.page') ?? pageRef.current;
    if (page) applySurfaceTheme(page, themeForMonth(today.year, today.month, today));
    if (active) setPageTitle([`${displayYear} 年`, '年度概览']);
  }, [active, displayYear, pageRef, today]);

  return (
    <div className="year" ref={rootRef}>
      <ScrollProgress />
      <header className="year__head">
        <a className="year__back" href="#/">
          ← 回到相册
        </a>
        <h1 tabIndex={-1}>{displayYear} 年</h1>
        <p className="year__sub">年度概览 · 把十二个月铺在一张纸上</p>
        <p className="year__stat">
          {summary.totalPhotos > 0
            ? `全年 ${summary.totalPhotos} 张照片 · ${summary.photoDays} 天留下照片 · ${summary.monthsWithPhotos} 个月份`
            : `${displayYear} 年还没有留下照片`}
        </p>
        <nav className="year__nav" aria-label="年份与相册导航">
          <a href={`#/year/${displayYear - 1}`}>← {displayYear - 1} 年</a>
          {displayYear !== today.year && (
            <a href="#/year" className="is-current">
              回到今年
            </a>
          )}
          <a href={`#/year/${displayYear + 1}`}>{displayYear + 1} 年 →</a>
          <a href="#/days">月历</a>
          <a href="#/timeline">时光轴</a>
          <a href="#/scenes">图鉴</a>
          <a href="#/wish">祝福卡</a>
          <a href="#/about">关于</a>
        </nav>
      </header>

      <div className="year__view" key={displayYear}>
        <section className="year__stats" aria-label="全年统计">
          <div className="year__tiles">
            <div className="year__tile">
              <span className="year__tile-num">{summary.totalPhotos}</span>
              <span className="year__tile-label">全年照片</span>
            </div>
            <div className="year__tile">
              <span className="year__tile-num">{summary.photoDays}</span>
              <span className="year__tile-label">有照片的天数</span>
            </div>
            <div className="year__tile">
              <span className="year__tile-num">{summary.monthsWithPhotos}</span>
              <span className="year__tile-label">留下照片的月份</span>
            </div>
            <div className="year__tile">
              <span className="year__tile-num">
                {summary.busiestMonth ? `${summary.busiestMonth} 月` : '—'}
              </span>
              <span className="year__tile-label">最活跃的月份</span>
            </div>
          </div>
          <div className="year__seasons" aria-label="季节分布">
            {SEASON_ORDER.map((season, index) => {
              const value = seasons[season];
              const ratio = value / seasonMax;
              return (
                <div className="year__season" key={season}>
                  <span className="year__season-name">
                    {SEASONS[season].name}
                    <small>{SEASONS[season].en}</small>
                  </span>
                  <span className="year__bar">
                    <i
                      className="year__bar-fill"
                      style={cssVars({
                        '--bar-ratio': ratio.toFixed(4),
                        '--bar-delay': `${index * 90}ms`
                      })}
                    />
                  </span>
                  <span className="year__season-num">{value}</span>
                </div>
              );
            })}
          </div>
        </section>

        <ol className="year__months">
          {summary.months.map((month, index) => {
            const theme = SEASONS[month.season];
            const isBusiest = summary.busiestMonth === month.month;
            return (
              <li key={month.monthKey}>
                <a
                  className={`year__month${month.photos === 0 ? ' is-empty' : ''}`}
                  href={`#/days/${month.monthKey}`}
                  style={cssVars({ '--reveal-delay': `${index * 45}ms` })}
                  aria-label={`${displayYear} 年 ${month.month} 月，${theme.name}季，${month.photos} 张照片，${month.photoDays} 天有照片`}
                >
                  <span className="year__month-head">
                    <strong>{month.month} 月</strong>
                    <span className="year__month-season">
                      {theme.name} · {theme.en}
                    </span>
                    {isBusiest && <span className="year__badge">最多</span>}
                  </span>
                  <span className="year__heat" aria-hidden="true">
                    {month.cells.map((cell) => {
                      const level =
                        cell.count === 0
                          ? ''
                          : cell.count === 1
                            ? ' is-1'
                            : cell.count === 2
                              ? ' is-2'
                              : ' is-3';
                      return (
                        <i
                          key={cell.day}
                          className={`year__cell${level}${cell.holiday ? ' is-holiday' : ''}`}
                        />
                      );
                    })}
                  </span>
                  <span className="year__month-meta">
                    {month.photos > 0
                      ? `${month.photos} 张 · ${month.photoDays} 天`
                      : '还没有照片'}
                  </span>
                </a>
              </li>
            );
          })}
        </ol>

        {summary.totalPhotos === 0 && (
          <div className="empty year__empty">
            <p className="empty__title">这一年还没有留下照片</p>
            <p className="empty__hint">去翻翻别的年份，或者把新照片放进相册。</p>
            <div className="empty__actions">
              <a href={`#/year/${displayYear - 1}`}>看 {displayYear - 1} 年</a>
              <a href="#/upload">整理相册</a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
