import type { CSSProperties } from 'react';
import type { BackgroundRecipe } from './background';
import { backgroundRecipe, recipeStyle } from './background';
import { dayInfo, parseDateParam, seasonOf } from './calendar';
import { holidayOf } from './holidays';
import type { DayInfo } from '../types';

/** 全站统一的产品名：页签标题与静态文案都从这里取 */
export const APP_NAME = '四季成长相册';

/**
 * 一层页面自己的纸面主题。
 * 主题直接渲染为页面容器上的属性与变量，不再由子组件挂载后回写 DOM。
 */
export interface SurfaceTheme {
  season: DayInfo['season'] | null;
  dayKey?: string;
  holiday?: { id: string; tint?: string | undefined } | null;
  recipe?: BackgroundRecipe;
}

/** 中性纸面：整理相册等不属于任何季节的页面 */
export const NEUTRAL_THEME: SurfaceTheme = { season: null };

export function themeForDay(day: DayInfo): SurfaceTheme {
  const holiday = holidayOf(day);
  return {
    season: day.season,
    dayKey: day.key,
    holiday: holiday ? { id: holiday.id, tint: holiday.tint } : null,
    recipe: backgroundRecipe(day.seed, day.season)
  };
}

export function themeForMonth(year: number, month: number, today: DayInfo): SurfaceTheme {
  const season = seasonOf(month);
  const isCurrent = year === today.year && month === today.month;
  const seed = year * 10000 + month * 100 + (isCurrent ? today.day : 1);
  return { season, recipe: backgroundRecipe(seed, season) };
}

/** 首页跟系统日期，也支持 ?date= 预览 */
export function themeForHome(search: string): SurfaceTheme {
  return themeForDay(dayInfo(parseDateParam(search)));
}

export interface SurfaceProps {
  'data-season'?: string;
  'data-day'?: string;
  'data-holiday'?: string;
  style: CSSProperties;
}

/**
 * 主题的唯一序列化出口：页面容器与换页遮罩拿同一份属性和变量，
 * 不依赖页面子组件挂载后再次计算，也不会出现遮罩与落地页色差。
 */
export function surfaceThemeProps(theme: SurfaceTheme): SurfaceProps {
  const props: SurfaceProps = { style: {} };
  const vars: Record<string, string> = theme.recipe ? { ...recipeStyle(theme.recipe) } : {};
  if (theme.holiday?.tint) vars['--holiday-tint'] = theme.holiday.tint;
  props.style = vars as unknown as CSSProperties;
  if (theme.season) props['data-season'] = theme.season;
  if (theme.dayKey) props['data-day'] = theme.dayKey;
  if (theme.holiday) props['data-holiday'] = theme.holiday.id;
  return props;
}

/** 统一的页面标题格式：片段 · 片段 · 产品名 */
export function setPageTitle(parts: readonly string[]): void {
  document.title = [...parts, APP_NAME].join(' · ');
}
