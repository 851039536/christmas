import { useEffect, useState } from 'react';
import { dayInfo, parseDateParam, parseDayKey } from '../lib/calendar';
import type { DayInfo } from '../types';

/**
 * 当前日期：支持 #/day/YYYY-MM-DD 固定某一天与 ?date=YYYY-MM-DD 预览；
 * 无固定日期时跟随系统日期，每 60 秒与页面重新可见时检查一次，跨过午夜会自动换日。
 *
 * 这里只负责日期本身：主题、背景与页面标题由页面图层/路由层各自维护，
 * 避免换页期间两个卡片实例同时改写全局状态。
 */
export function useDayInfo(pinnedKey?: string): DayInfo {
  const [day, setDay] = useState<DayInfo>(() => {
    const pinned = pinnedKey ? parseDayKey(pinnedKey) : null;
    return dayInfo(pinned ?? parseDateParam(window.location.search));
  });

  useEffect(() => {
    if (pinnedKey) {
      const pinned = parseDayKey(pinnedKey);
      if (pinned) {
        setDay(dayInfo(pinned));
        return;
      }
    }

    const check = () => {
      setDay((prev) => {
        const next = dayInfo(parseDateParam(window.location.search));
        return next.key === prev.key ? prev : next;
      });
    };

    check();
    const timer = window.setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [pinnedKey]);

  return day;
}
