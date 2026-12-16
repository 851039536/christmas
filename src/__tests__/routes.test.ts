import { describe, expect, it } from 'vitest';
import {
  calendarHrefForDay,
  parseHashRoute,
  resolvedMonth,
  routeId,
  transitionBetween
} from '../hooks/useHashRoute';

describe('parseHashRoute', () => {
  it('空 hash 与未知路径回落到主页', () => {
    expect(parseHashRoute('')).toEqual({ name: 'card' });
    expect(parseHashRoute('#/')).toEqual({ name: 'card' });
    expect(parseHashRoute('#/anything')).toEqual({ name: 'card' });
  });

  it('解析照片管理页', () => {
    expect(parseHashRoute('#/upload')).toEqual({ name: 'upload' });
    expect(parseHashRoute('#/upload/')).toEqual({ name: 'upload' });
  });

  it('解析时光轴、年度概览与四季图鉴（含参数校验）', () => {
    expect(parseHashRoute('#/timeline')).toEqual({ name: 'timeline' });
    expect(parseHashRoute('#/timeline/')).toEqual({ name: 'timeline' });
    expect(parseHashRoute('#/year')).toEqual({ name: 'year' });
    expect(parseHashRoute('#/year/2026')).toEqual({ name: 'year', year: 2026 });
    expect(parseHashRoute('#/year/2026/')).toEqual({ name: 'year', year: 2026 });
    expect(parseHashRoute('#/year/0000')).toEqual({ name: 'card' });
    expect(parseHashRoute('#/year/26')).toEqual({ name: 'card' });
    expect(parseHashRoute('#/year/2026/extra')).toEqual({ name: 'card' });
    expect(parseHashRoute('#/scenes')).toEqual({ name: 'scenes' });
    expect(parseHashRoute('#/scenes/winter')).toEqual({ name: 'scenes', season: 'winter' });
    expect(parseHashRoute('#/scenes/spring/')).toEqual({ name: 'scenes', season: 'spring' });
    expect(parseHashRoute('#/scenes/foo')).toEqual({ name: 'card' });
    expect(parseHashRoute('#/scenes/winter/extra')).toEqual({ name: 'card' });
  });

  it('解析祝福卡、关于与玩法页面', () => {
    expect(parseHashRoute('#/wish')).toEqual({ name: 'wish' });
    expect(parseHashRoute('#/wish/')).toEqual({ name: 'wish' });
    expect(parseHashRoute('#/about')).toEqual({ name: 'about' });
    expect(parseHashRoute('#/about/')).toEqual({ name: 'about' });
    expect(parseHashRoute('#/wish/extra')).toEqual({ name: 'card' });
    expect(parseHashRoute('#/about/extra')).toEqual({ name: 'card' });
  });

  it('解析日历页与月份', () => {
    expect(parseHashRoute('#/days')).toEqual({ name: 'days' });
    expect(parseHashRoute('#/days/2026-12')).toEqual({ name: 'days', month: '2026-12' });
    expect(parseHashRoute('#/days/2026-13')).toEqual({ name: 'card' });
    expect(parseHashRoute('#/days/2026-00')).toEqual({ name: 'card' });
  });

  it('解析单日页并校验日期', () => {
    expect(parseHashRoute('#/day/2026-12-25')).toEqual({ name: 'day', key: '2026-12-25' });
    expect(parseHashRoute('#/day/2026-12-25/')).toEqual({ name: 'day', key: '2026-12-25' });
    expect(parseHashRoute('#/day/2026-02-30')).toEqual({ name: 'card' });
    expect(parseHashRoute('#/day/today')).toEqual({ name: 'card' });
  });

  it('月份与日期零填充', () => {
    expect(parseHashRoute('#/day/2026-1-5')).toEqual({ name: 'card' });
    expect(parseHashRoute('#/days/2026-1')).toEqual({ name: 'card' });
  });
});

describe('routeId', () => {
  it('同类页面同一个 id，参数不同则不同', () => {
    expect(routeId(parseHashRoute('#/'))).toBe('card');
    expect(routeId(parseHashRoute('#/upload'))).toBe('upload');
    expect(routeId(parseHashRoute('#/timeline'))).toBe('timeline');
    expect(routeId(parseHashRoute('#/wish'))).toBe('wish');
    expect(routeId(parseHashRoute('#/about'))).toBe('about');
    expect(routeId(parseHashRoute('#/year'))).toBe('year:current');
    expect(routeId(parseHashRoute('#/year/2026'))).toBe('year:2026');
    expect(routeId(parseHashRoute('#/year/2026'))).not.toBe(
      routeId(parseHashRoute('#/year/2025'))
    );
    expect(routeId(parseHashRoute('#/scenes'))).toBe('scenes:current');
    expect(routeId(parseHashRoute('#/scenes/winter'))).toBe('scenes:winter');
    expect(routeId(parseHashRoute('#/scenes/winter'))).not.toBe(
      routeId(parseHashRoute('#/scenes/spring'))
    );
    expect(routeId(parseHashRoute('#/days/2026-12'))).toBe('days:2026-12');
    expect(routeId(parseHashRoute('#/days/2026-01'))).not.toBe(
      routeId(parseHashRoute('#/days/2026-12'))
    );
    expect(routeId(parseHashRoute('#/day/2026-12-25'))).toBe('day:2026-12-25');
    expect(routeId(parseHashRoute('#/day/2026-12-25'))).not.toBe(
      routeId(parseHashRoute('#/day/2026-12-26'))
    );
  });

  it('非法 hash 与主页共用同一个 id', () => {
    expect(routeId(parseHashRoute('#/anything'))).toBe('card');
  });
});

describe('导航语义 transitionBetween', () => {
  const todayMonth = '2026-12';
  const at = (hash: string) => parseHashRoute(hash);

  it('同为日历只翻月，并按月份先后给方向', () => {
    expect(transitionBetween(at('#/days/2026-11'), at('#/days/2026-12'), todayMonth)).toEqual({
      kind: 'month',
      monthDirection: 'next',
      dayDirection: 'none'
    });
    expect(transitionBetween(at('#/days/2027-01'), at('#/days/2026-12'), todayMonth)).toEqual({
      kind: 'month',
      monthDirection: 'prev',
      dayDirection: 'none'
    });
  });

  it('默认当前月与显式当前月视为同一页，不触发过渡', () => {
    expect(transitionBetween(at('#/days'), at('#/days/2026-12'), todayMonth).kind).toBe('none');
    expect(transitionBetween(at('#/days/2026-12'), at('#/days'), todayMonth).kind).toBe('none');
    expect(resolvedMonth(at('#/days'), todayMonth)).toBe('2026-12');
  });

  it('日与日之间按日期先后给方向，同一天不动', () => {
    expect(transitionBetween(at('#/day/2026-03-05'), at('#/day/2026-03-08'), todayMonth)).toEqual({
      kind: 'day',
      monthDirection: 'none',
      dayDirection: 'next'
    });
    expect(
      transitionBetween(at('#/day/2026-03-08'), at('#/day/2026-03-05'), todayMonth).dayDirection
    ).toBe('prev');
    expect(
      transitionBetween(at('#/day/2026-03-08'), at('#/day/2026-03-08'), todayMonth).kind
    ).toBe('none');
  });

  it('进入某一天算到达，离开某一天回首页算整页交接', () => {
    expect(transitionBetween(at('#/days/2026-12'), at('#/day/2026-12-24'), todayMonth).kind).toBe(
      'day'
    );
    expect(transitionBetween(at('#/'), at('#/day/2026-12-24'), todayMonth).kind).toBe('day');
    expect(transitionBetween(at('#/day/2026-12-24'), at('#/'), todayMonth).kind).toBe('page');
  });

  it('卡片、日历、整理页之间是整页交接', () => {
    expect(transitionBetween(at('#/'), at('#/days'), todayMonth).kind).toBe('page');
    expect(transitionBetween(at('#/days'), at('#/upload'), todayMonth).kind).toBe('page');
    expect(transitionBetween(at('#/upload'), at('#/'), todayMonth).kind).toBe('page');
    expect(transitionBetween(at('#/upload'), at('#/upload'), todayMonth).kind).toBe('none');
  });

  it('时光轴与图鉴：进入是整页交接，图鉴内切季节原地换页', () => {
    expect(transitionBetween(at('#/'), at('#/timeline'), todayMonth).kind).toBe('page');
    expect(transitionBetween(at('#/timeline'), at('#/scenes'), todayMonth).kind).toBe('page');
    expect(transitionBetween(at('#/scenes'), at('#/timeline'), todayMonth).kind).toBe('page');
    expect(transitionBetween(at('#/scenes'), at('#/days'), todayMonth).kind).toBe('page');
    expect(transitionBetween(at('#/timeline'), at('#/timeline'), todayMonth).kind).toBe('none');
    expect(transitionBetween(at('#/scenes/spring'), at('#/scenes/winter'), todayMonth)).toEqual({
      kind: 'none',
      monthDirection: 'none',
      dayDirection: 'none'
    });
    expect(transitionBetween(at('#/scenes'), at('#/day/2026-12-25'), todayMonth).kind).toBe('day');
  });

  it('年度概览：进入是整页交接，年份间原地换页', () => {
    expect(transitionBetween(at('#/'), at('#/year/2026'), todayMonth).kind).toBe('page');
    expect(transitionBetween(at('#/timeline'), at('#/year'), todayMonth).kind).toBe('page');
    expect(transitionBetween(at('#/year/2026'), at('#/days/2026-12'), todayMonth).kind).toBe('page');
    expect(transitionBetween(at('#/year/2026'), at('#/day/2026-12-25'), todayMonth).kind).toBe('day');
    expect(transitionBetween(at('#/year/2026'), at('#/year/2025'), todayMonth)).toEqual({
      kind: 'none',
      monthDirection: 'none',
      dayDirection: 'none'
    });
  });

  it('祝福卡与关于页：进入与离开都是整页交接', () => {
    expect(transitionBetween(at('#/'), at('#/wish'), todayMonth).kind).toBe('page');
    expect(transitionBetween(at('#/wish'), at('#/about'), todayMonth).kind).toBe('page');
    expect(transitionBetween(at('#/about'), at('#/timeline'), todayMonth).kind).toBe('page');
    expect(transitionBetween(at('#/about'), at('#/about'), todayMonth).kind).toBe('none');
  });
});

describe('calendarHrefForDay', () => {
  it('从单日页去日历会带上这一天所在的月份', () => {
    expect(calendarHrefForDay('2026-03-05')).toBe('#/days/2026-03');
    expect(calendarHrefForDay('2026-12-25')).toBe('#/days/2026-12');
  });
});
