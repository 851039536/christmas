import { useEffect, useState } from 'react';
import { dayKeyOf, monthKeyOf, parseDayKey, parseMonthKey } from '../lib/calendar';
import type { Season } from '../types';

export type Route =
  | { name: 'card' }
  | { name: 'days'; month?: string }
  | { name: 'day'; key: string }
  | { name: 'timeline' }
  | { name: 'year'; year?: number }
  | { name: 'scenes'; season?: Season }
  | { name: 'wish' }
  | { name: 'about' }
  | { name: 'upload' };

const SEASON_LIST: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];

function isSeason(value: string): value is Season {
  return (SEASON_LIST as readonly string[]).includes(value);
}

/** 路由的稳定标识：用于判断是否真的换了页面，决定要不要播过渡 */
export function routeId(route: Route): string {
  if (route.name === 'days') return `days:${route.month ?? 'current'}`;
  if (route.name === 'day') return `day:${route.key}`;
  if (route.name === 'scenes') return `scenes:${route.season ?? 'current'}`;
  if (route.name === 'year') return `year:${route.year ?? 'current'}`;
  return route.name;
}

export type TransitionKind = 'none' | 'page' | 'month' | 'day';
export type StepDirection = 'next' | 'prev' | 'none';

export interface TransitionSpec {
  kind: TransitionKind;
  monthDirection: StepDirection;
  dayDirection: StepDirection;
}

/** `#/days` 的「当前月」按系统日期解析；调用方传入 todayMonth（YYYY-MM） */
export function resolvedMonth(route: Route, todayMonth: string): string | null {
  if (route.name !== 'days') return null;
  return route.month ?? todayMonth;
}

/** 单日页底部「日历」入口：回到这一天所在的月份，而不是丢失上下文跳回当前月 */
export function calendarHrefForDay(dayKey: string): string {
  return `#/days/${dayKey.slice(0, 7)}`;
}

const NO_STEP: TransitionSpec = { kind: 'none', monthDirection: 'none', dayDirection: 'none' };

/**
 * 导航语义：
 * - 同为日历：只换月份，原位翻格阵（当前月默认路由与显式当前月视为同一页）
 * - 日 ↔ 日：按日期先后给方向
 * - 任何页面进入某一天：作为「到达」处理
 * - 其它：整页交接（卡片 / 日历 / 整理相册之间，或从某一天回到首页）
 */
export function transitionBetween(
  from: Route,
  to: Route,
  todayMonth: string
): TransitionSpec {
  if (from.name === 'days' && to.name === 'days') {
    const a = resolvedMonth(from, todayMonth);
    const b = resolvedMonth(to, todayMonth);
    if (a === b) return NO_STEP;
    return {
      kind: 'month',
      monthDirection: (b ?? '') > (a ?? '') ? 'next' : 'prev',
      dayDirection: 'none'
    };
  }

  if (from.name === 'day' && to.name === 'day') {
    if (from.key === to.key) return NO_STEP;
    return {
      kind: 'day',
      monthDirection: 'none',
      dayDirection: to.key > from.key ? 'next' : 'prev'
    };
  }

  // 图鉴内切换季节原地换页，不创建纸幕（由 App 单独处理）
  if (from.name === 'scenes' && to.name === 'scenes') return NO_STEP;

  // 年度概览内切换年份同样原地换页
  if (from.name === 'year' && to.name === 'year') return NO_STEP;

  if (to.name === 'day') {
    return { kind: 'day', monthDirection: 'none', dayDirection: 'none' };
  }

  if (routeId(from) === routeId(to)) return NO_STEP;

  return { kind: 'page', monthDirection: 'none', dayDirection: 'none' };
}

/** 纯解析：便于测试，非法日期回落到主页 */
export function parseHashRoute(hash: string): Route {
  const path = hash
    .replace(/^#\/?/, '')
    .replace(/\/+$/, '')
    .trim();

  if (!path) return { name: 'card' };
  if (path === 'upload' || path.startsWith('upload/')) return { name: 'upload' };
  if (path === 'timeline' || path.startsWith('timeline/')) return { name: 'timeline' };
  if (path === 'wish') return { name: 'wish' };
  if (path === 'about') return { name: 'about' };
  if (path === 'days') return { name: 'days' };
  if (path === 'scenes') return { name: 'scenes' };
  if (path === 'year') return { name: 'year' };

  const year = /^year\/([1-9]\d{3})$/.exec(path);
  if (year) return { name: 'year', year: Number(year[1]) };

  const scenes = /^scenes\/([^/]+)$/.exec(path);
  if (scenes) {
    return isSeason(scenes[1]) ? { name: 'scenes', season: scenes[1] } : { name: 'card' };
  }

  const month = /^days\/([^/]+)$/.exec(path);
  if (month) {
    const parsed = parseMonthKey(month[1]);
    return parsed
      ? { name: 'days', month: monthKeyOf(parsed.year, parsed.month) }
      : { name: 'card' };
  }

  const day = /^day\/([^/]+)$/.exec(path);
  if (day) {
    const date = parseDayKey(day[1]);
    return date ? { name: 'day', key: dayKeyOf(date) } : { name: 'card' };
  }

  return { name: 'card' };
}

function readRoute(): Route {
  return parseHashRoute(window.location.hash);
}

/** 极简 hash 路由：#/days 日历、#/day/YYYY-MM-DD 单日、#/timeline 时光轴、#/year[/YYYY] 年度概览、#/scenes/季节 图鉴、#/wish 祝福卡、#/about 关于与玩法、#/upload 整理相册；静态部署不依赖服务端重写 */
export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(readRoute);

  useEffect(() => {
    const onChange = () => setRoute(readRoute());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return route;
}
