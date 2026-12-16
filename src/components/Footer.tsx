import type { RefObject } from 'react';
import { dayInfo, formatDay, parseDayKey } from '../lib/calendar';
import { calendarHrefForDay } from '../hooks/useHashRoute';

interface Props {
  footRef: RefObject<HTMLElement | null>;
  /** 当前页显示的日期，用来把「日历」入口带回这一天所在的月份 */
  dayKey: string;
  isPinned: boolean;
  /** 当天自己的照片数 */
  realCount: number;
  /** 当前页面实际展示的照片数（首页「今日精选」可能来自整个相册） */
  shownCount: number;
  /** 上一个 / 下一个有照片的日期，没有则为 null */
  prevPhoto: string | null;
  nextPhoto: string | null;
  /** 当天在「有照片日期」列表中的序号，-1 表示当天没有照片 */
  photoIndex: number;
  photoTotal: number;
  /** 冬季故事模式：没有当天实拍时用「这个故事…」描述跨幕挑选的照片 */
  story?: boolean;
}

function dayTitle(key: string): string {
  const date = parseDayKey(key);
  return date ? formatDay(dayInfo(date)) : key;
}

export function Footer({
  footRef,
  dayKey,
  isPinned,
  realCount,
  shownCount,
  prevPhoto,
  nextPhoto,
  photoIndex,
  photoTotal,
  story = false
}: Props) {
  const tip =
    realCount > 0
      ? `这一天留下了 ${realCount} 张照片`
      : isPinned
        ? '这一天还没有照片'
        : story
          ? shownCount > 0
            ? `这个故事从相册里为你挑了 ${shownCount} 张`
            : '相册里还没有照片'
          : shownCount > 0
            ? `今天从相册里为你挑了 ${shownCount} 张`
            : '相册里还没有照片';

  const counter =
    photoIndex >= 0
      ? `第 ${photoIndex + 1} 天，共 ${photoTotal} 天有照片`
      : photoTotal > 0
        ? `共 ${photoTotal} 天有照片`
        : '';

  return (
    <footer className="foot" ref={footRef}>
      <div className="foot__stack">
        <p className="foot__tip">{tip}</p>
      </div>
      <nav className="foot__links" aria-label="日期与相册">
        {photoTotal > 0 && (
          <>
            {prevPhoto ? (
              <a href={`#/day/${prevPhoto}`} title={dayTitle(prevPhoto)}>
                前一天
              </a>
            ) : (
              <span className="is-off" aria-hidden="true">
                前一天
              </span>
            )}
            {counter && <span className="foot__index">{counter}</span>}
            {nextPhoto ? (
              <a href={`#/day/${nextPhoto}`} title={dayTitle(nextPhoto)}>
                后一天
              </a>
            ) : (
              <span className="is-off" aria-hidden="true">
                后一天
              </span>
            )}
          </>
        )}
        {isPinned && <a href="#/">今天</a>}
        <a href={calendarHrefForDay(dayKey)}>日历</a>
        <a href="#/timeline">时光轴</a>
        <a href="#/scenes">图鉴</a>
        <a href="#/wish">祝福卡</a>
        <a href="#/about">关于</a>
        <a className="foot__upload" href="#/upload">
          整理相册
        </a>
      </nav>
    </footer>
  );
}
