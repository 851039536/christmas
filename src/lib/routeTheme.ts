import { dayInfo, parseDayKey, parseMonthKey } from './calendar';
import {
  NEUTRAL_THEME,
  themeForDay,
  themeForHome,
  themeForMonth
} from './pageTheme';
import type { SurfaceTheme } from './pageTheme';
import type { Route } from '../hooks/useHashRoute';
import type { DayInfo, Season } from '../types';

/** 图鉴没有天然月份；用每季代表月生成稳定的示例纸面 */
export const SEASON_MONTH: Record<Season, number> = {
  spring: 4,
  summer: 7,
  autumn: 10,
  winter: 12
};

/** 图鉴所选季节；未指定时跟随今天的季节 */
export function resolvedSeason(route: Route, today: DayInfo = dayInfo()): Season {
  if (route.name === 'scenes' && route.season) return route.season;
  return today.season;
}

/**
 * 目标页的纸面主题：遮罩与页面容器共用这一份结果。
 * search 用于首页的可选 ?date= 预览；其它页面不依赖地址栏查询串。
 */
export function themeForRoute(
  route: Route,
  today: DayInfo = dayInfo(),
  search = ''
): SurfaceTheme {
  if (route.name === 'upload') return NEUTRAL_THEME;
  if (
    route.name === 'timeline' ||
    route.name === 'year' ||
    route.name === 'wish' ||
    route.name === 'about'
  ) {
    return themeForMonth(today.year, today.month, today);
  }
  if (route.name === 'scenes') {
    return themeForMonth(today.year, SEASON_MONTH[resolvedSeason(route, today)], today);
  }
  if (route.name === 'days') {
    const current = parseMonthKey(route.month ?? '') ?? { year: today.year, month: today.month };
    return themeForMonth(current.year, current.month, today);
  }
  if (route.name === 'day') {
    const date = parseDayKey(route.key);
    return themeForDay(date ? dayInfo(date) : today);
  }
  return themeForHome(search);
}
