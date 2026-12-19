import type { StepDirection } from '../hooks/useHashRoute';
import type { Route } from '../hooks/useHashRoute';
import { PAGE_MOTION } from '../config';

export type PageMotion = (typeof PAGE_MOTION.choices)[number];

export type MotionStage = 'covering' | 'painting' | 'revealing';

export interface ActiveMotion {
  token: number;
  from: Route;
  to: Route;
  motion: PageMotion;
  stage: MotionStage;
  dayDirection: StepDirection;
}

export interface MotionState {
  active: ActiveMotion | null;
  lastMotion: PageMotion | null;
  nextToken: number;
}

export const INITIAL_MOTION_STATE: MotionState = {
  active: null,
  lastMotion: null,
  nextToken: 0
};

export type MotionEvent =
  | {
      type: 'start';
      from: Route;
      to: Route;
      dayDirection: StepDirection;
      random?: () => number;
      motion?: PageMotion;
    }
  | { type: 'cover-end'; token: number }
  | { type: 'paint-end'; token: number }
  | { type: 'reveal-end'; token: number }
  | { type: 'cancel' };

/**
 * 随机选一种形态；通过注入随机源与「上一次」保证可测且不会连续重复。
 * 随机源返回越界值或 NaN 时退回第一项，不让一次坏随机卡住换页。
 */
export function pickPageMotion(
  previous: PageMotion | null,
  random: () => number = Math.random
): PageMotion {
  const candidates = PAGE_MOTION.choices.filter((motion) => motion !== previous);
  const roll = random();
  const safe = Number.isFinite(roll) ? Math.min(Math.max(roll, 0), 0.999999999) : 0;
  return candidates[Math.floor(safe * candidates.length)]!;
}

/**
 * 一次整页交接的纯状态机。异步动画/帧回调只带 token 进来：
 * 过期或阶段不符的事件会原样返回旧状态，调用方据此丢弃。
 */
export function reduceMotion(state: MotionState, event: MotionEvent): MotionState {
  switch (event.type) {
    case 'start': {
      if (state.active) return state;
      const motion =
        event.motion ?? pickPageMotion(state.lastMotion, event.random ?? Math.random);
      const token = state.nextToken + 1;
      return {
        active: {
          token,
          from: event.from,
          to: event.to,
          motion,
          stage: 'covering',
          dayDirection: event.dayDirection
        },
        lastMotion: motion,
        nextToken: token
      };
    }
    case 'cancel':
      return state.active ? { ...state, active: null } : state;
    default: {
      const { active } = state;
      if (!active || active.token !== event.token) return state;
      if (event.type === 'cover-end' && active.stage === 'covering') {
        return { ...state, active: { ...active, stage: 'painting' } };
      }
      if (event.type === 'paint-end' && active.stage === 'painting') {
        return { ...state, active: { ...active, stage: 'revealing' } };
      }
      if (event.type === 'reveal-end' && active.stage === 'revealing') {
        return { ...state, active: null };
      }
      return state;
    }
  }
}
