import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { SEASONS } from '../config';
import { backgroundRecipe } from '../lib/background';
import {
  dayInfo,
  monthDays,
  monthKeyOf,
  parseMonthKey,
  seasonOf,
  shiftMonth
} from '../lib/calendar';
import type { YearMonth } from '../lib/calendar';
import { holidayOf } from '../lib/holidays';
import { applySurfaceTheme, setPageTitle, themeForMonth } from '../lib/pageTheme';
import { photosForDay } from '../lib/photos';
import { cssVars } from '../lib/styles';
import type { StepDirection } from '../hooks/useHashRoute';
import { ScrollProgress } from './ScrollProgress';

const WEEK_LABELS = ['日', '一', '二', '三', '四', '五', '六'];
const SCROLL_PREFIX = 'album:days-scroll:';

interface Props {
  /** #/days/YYYY-MM；为空时显示当月 */
  month?: string | undefined;
  /** 是否为当前活动页面：只有活动页可以写页签标题 */
  active: boolean;
  /** App 的页面容器：主题写到这一层自己的 .page 上 */
  pageRef: RefObject<HTMLDivElement | null>;
  /** 同为日历页内翻月时的方向，用来决定格阵从哪一侧进入 */
  monthDirection?: StepDirection;
}

function readScroll(key: string): number {
  try {
    const raw = window.sessionStorage.getItem(SCROLL_PREFIX + key);
    const value = raw ? Number(raw) : 0;
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function saveScroll(key: string, top: number): void {
  try {
    window.sessionStorage.setItem(SCROLL_PREFIX + key, String(Math.max(0, Math.round(top))));
  } catch {
    // 无痕模式或存储被禁用时忽略：只是少一次滚动恢复
  }
}

export function DaysPage({ month, active, pageRef, monthDirection = 'none' }: Props) {
  const today = dayInfo();
  const current: YearMonth = parseMonthKey(month ?? '') ?? {
    year: today.year,
    month: today.month
  };
  const season = seasonOf(current.month);
  const theme = SEASONS[season];
  const monthKey = monthKeyOf(current.year, current.month);
  const { firstWeekday, days } = monthDays({ year: current.year, month: current.month });
  const prev = shiftMonth(current, -1);
  const next = shiftMonth(current, 1);
  const isCurrentMonth = current.year === today.year && current.month === today.month;

  let daysWithPhotos = 0;
  let total = 0;
  for (const item of days) {
    const count = photosForDay(item.key).length;
    if (count > 0) daysWithPhotos += 1;
    total += count;
  }
  const stats = { daysWithPhotos, total };

  const rootRef = useRef<HTMLDivElement>(null);
  const initialKeyRef = useRef(monthKey);
  const prevKeyRef = useRef(monthKey);
  const scrollStateRef = useRef({ key: monthKey, top: 0 });

  // 主题与页签标题：只写当前页面容器，不再碰 body
  useLayoutEffect(() => {
    const page = rootRef.current?.closest<HTMLElement>('.page') ?? pageRef.current;
    if (page) applySurfaceTheme(page, themeForMonth(current.year, current.month, today));
    if (active) setPageTitle([`${current.year} 年 ${current.month} 月`]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- today 每次渲染都是新对象，只跟会变的日号走
  }, [active, current.year, current.month, isCurrentMonth, season, today.day, pageRef]);

  // 从单日页返回同月时恢复滚动位置；卸载时把最后的位置记到当前月份名下
  useLayoutEffect(() => {
    const root = rootRef.current;
    const scroller = root?.closest<HTMLElement>('.page');
    if (!scroller) return;
    const key = initialKeyRef.current;
    scroller.scrollTop = readScroll(key);
    scrollStateRef.current = { key, top: scroller.scrollTop };

    const onScroll = () => {
      scrollStateRef.current.top = scroller.scrollTop;
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      saveScroll(scrollStateRef.current.key, scrollStateRef.current.top);
    };
  }, []);

  // 同页翻月：只把格阵送回顶部，方向与滚动恢复交给新月份重新开始
  useLayoutEffect(() => {
    if (prevKeyRef.current === monthKey) return;
    prevKeyRef.current = monthKey;
    scrollStateRef.current = { key: monthKey, top: 0 };
    const scroller = rootRef.current?.closest<HTMLElement>('.page');
    if (scroller) scroller.scrollTop = 0;
  }, [monthKey]);

  return (
    <div className="days" ref={rootRef}>
      <ScrollProgress />
      <header className="days__head">
        <a className="days__back" href="#/">
          ← 回到相册
        </a>
        <div className="days__title" key={`title-${monthKey}`} data-dir={monthDirection}>
          <h1 tabIndex={-1}>
            {current.year} 年 {current.month} 月
          </h1>
          <p className="days__sub">
            {theme.name} · {theme.en} · 把日子慢慢收进相册
          </p>
          <p className="days__stat">
            {stats.total > 0
              ? `这个月有 ${stats.daysWithPhotos} 天留下了照片，共 ${stats.total} 张`
              : '这个月还没有留下照片'}
          </p>
        </div>
        <nav className="days__nav" aria-label="月份导航">
          <a href={`#/days/${monthKeyOf(prev.year, prev.month)}`}>← 上个月</a>
          <a
            href="#/days"
            className={isCurrentMonth ? 'is-current' : undefined}
            aria-current={isCurrentMonth ? 'page' : undefined}
          >
            这个月
          </a>
          <a href={`#/days/${monthKeyOf(next.year, next.month)}`}>下个月 →</a>
          <a href={`#/year/${current.year}`}>年度概览</a>
          <a href="#/timeline">时光轴</a>
          <a href="#/scenes">图鉴</a>
          <a href="#/wish">祝福卡</a>
          <a href="#/upload">整理相册</a>
          <a href="#/about">关于与玩法</a>
        </nav>
      </header>

      <div className="days__gridwrap" key={`grid-${monthKey}`} data-dir={monthDirection}>
        <div className="days__week" aria-hidden="true">
          {WEEK_LABELS.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>

        <div className="days__grid" role="list" aria-label={`${current.year} 年 ${current.month} 月`}>
          {Array.from({ length: firstWeekday }, (_, index) => (
            <span key={`pad-${index}`} className="days__pad" role="presentation" />
          ))}
          {days.map((item) => {
            const photos = photosForDay(item.key);
            const holiday = holidayOf({ year: current.year, month: current.month, day: item.day });
            const recipe = backgroundRecipe(Number(item.key.replace(/-/g, '')), season);
            const style = cssVars({
              '--cell-light': String(recipe.light),
              '--cell-warm': String(recipe.warm),
              ...(holiday?.tint ? { '--holiday-tint': holiday.tint } : {})
            });
            const isToday = item.key === today.key;
            const weekday = new Date(current.year, current.month - 1, item.day).getDay();
            const className = [
              'days__cell',
              isToday ? 'is-today' : '',
              photos.length > 0 ? '' : 'is-empty'
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <a
                key={item.key}
                className={className}
                href={`#/day/${item.key}`}
                role="listitem"
                aria-label={`${current.year} 年 ${current.month} 月 ${item.day} 日，星期${WEEK_LABELS[weekday]}，${photos.length ? `${photos.length} 张照片` : '暂无照片'}${holiday ? `，${holiday.label}` : ''}`}
                aria-current={isToday ? 'date' : undefined}
                style={style}
              >
                <span className="days__num">{item.day}</span>
                {photos.length > 0 && <span className="days__count">{photos.length}</span>}
                {holiday && <span className="days__holiday">{holiday.label}</span>}
                <span className="days__thumbs">
                  {photos.slice(0, 2).map((src) => (
                    <img key={src} src={src} alt="" loading="lazy" />
                  ))}
                </span>
              </a>
            );
          })}
        </div>

        <p className="days__legend">
          点选一个日子，回到那一天的时光。没有照片的日子会显示「这一天还没有照片」。
        </p>
      </div>
    </div>
  );
}
