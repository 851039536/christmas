import type { CSSProperties } from 'react';
import type { BackgroundRecipe } from './background';
import { backgroundRecipe, recipeStyle } from './background';
import { dayInfo, parseDateParam, seasonOf } from './calendar';
import { holidayOf } from './holidays';
import type { DayInfo } from '../types';

/** 全站统一的产品名：页签标题与静态文案都从这里取 */
export const APP_NAME = '四季成长相册';

const RECIPE_KEYS = [
  '--day-light',
  '--day-warm',
  '--day-vignette',
  '--day-sky-y',
  '--day-ambient'
] as const;

/**
 * 一层页面自己的纸面主题。
 * 换页时每个页面图层各自持有一份，不再写 body，淡出中的旧页不会被新页染色。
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

/** 把主题写到页面容器（.page）上：季节变量、日期标记、节日色与每日配方 */
export function applySurfaceTheme(target: HTMLElement, theme: SurfaceTheme): void {
  delete target.dataset.day;
  delete target.dataset.holiday;
  target.style.removeProperty('--holiday-tint');

  if (!theme.season) {
    delete target.dataset.season;
    for (const key of RECIPE_KEYS) target.style.removeProperty(key);
    return;
  }

  target.dataset.season = theme.season;
  if (theme.recipe) {
    for (const [name, value] of Object.entries(recipeStyle(theme.recipe))) {
      target.style.setProperty(name, value);
    }
  }
  if (theme.dayKey) target.dataset.day = theme.dayKey;
  if (theme.holiday) {
    target.dataset.holiday = theme.holiday.id;
    if (theme.holiday.tint) target.style.setProperty('--holiday-tint', theme.holiday.tint);
  }
}

/** 纸幕等临时层用：把主题直接展开成内联变量与 data 属性 */
export function surfaceProps(theme: SurfaceTheme): {
  'data-season'?: string;
  style: CSSProperties;
} {
  if (!theme.season) return { style: {} };
  const vars: Record<string, string> = { ...(theme.recipe ? recipeStyle(theme.recipe) : {}) };
  if (theme.holiday?.tint) vars['--holiday-tint'] = theme.holiday.tint;
  return {
    'data-season': theme.season,
    style: vars as unknown as CSSProperties
  };
}

/** 统一的页面标题格式：片段 · 片段 · 产品名 */
export function setPageTitle(parts: readonly string[]): void {
  document.title = [...parts, APP_NAME].join(' · ');
}
