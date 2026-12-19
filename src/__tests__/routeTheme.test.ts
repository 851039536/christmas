import { describe, expect, it } from 'vitest';
import { parseHashRoute } from '../hooks/useHashRoute';
import { dayInfo } from '../lib/calendar';
import {
  NEUTRAL_THEME,
  surfaceThemeProps,
  themeForDay,
  themeForMonth
} from '../lib/pageTheme';
import { SEASON_MONTH, resolvedSeason, themeForRoute } from '../lib/routeTheme';

const at = (year: number, month: number, day: number) => dayInfo(new Date(year, month - 1, day));
const today = at(2026, 12, 19);

describe('themeForRoute', () => {
  it('整理页永远是中性纸，不携带季节或每日配方', () => {
    const theme = themeForRoute(parseHashRoute('#/upload'), today);
    expect(theme).toBe(NEUTRAL_THEME);
    expect(surfaceThemeProps(theme)).toEqual({ style: {} });
  });

  it('图鉴用所选季节的代表月，未指定时跟随当天季节', () => {
    const explicit = parseHashRoute('#/scenes/spring');
    const fallback = parseHashRoute('#/scenes');
    expect(themeForRoute(explicit, today)).toEqual(
      themeForMonth(today.year, SEASON_MONTH.spring, today)
    );
    expect(resolvedSeason(fallback, today)).toBe('winter');
    expect(themeForRoute(fallback, today)).toEqual(
      themeForMonth(today.year, SEASON_MONTH.winter, today)
    );
  });

  it('月历与单日保持各自的月份/日期主题', () => {
    expect(themeForRoute(parseHashRoute('#/days/2026-04'), today)).toEqual(
      themeForMonth(2026, 4, today)
    );
    const day = at(2026, 12, 25);
    expect(themeForRoute(parseHashRoute('#/day/2026-12-25'), today)).toEqual(themeForDay(day));
  });

  it('首页主题支持 ?date= 预览', () => {
    expect(themeForRoute(parseHashRoute('#/'), today, '?date=2026-04-06')).toEqual(
      themeForDay(at(2026, 4, 6))
    );
  });
});

describe('surfaceThemeProps', () => {
  it('同一主题序列化结果同时适用于页面与过渡遮罩', () => {
    const theme = themeForDay(at(2026, 12, 25));
    const props = surfaceThemeProps(theme);
    expect(props['data-season']).toBe('winter');
    expect(props['data-day']).toBe('2026-12-25');
    expect(props['data-holiday']).toBeTruthy();
    expect(props.style).toHaveProperty('--day-light');
    expect(props.style).toHaveProperty('--day-warm');
    expect(props.style).toHaveProperty('--day-vignette');
    expect(props.style).toHaveProperty('--day-sky-y');
    expect(props.style).toHaveProperty('--day-ambient');
    expect(surfaceThemeProps(theme)).toEqual(props);
  });
});
