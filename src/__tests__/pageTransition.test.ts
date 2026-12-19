import { describe, expect, it } from 'vitest';
import { PAGE_MOTION } from '../config';
import {
  INITIAL_MOTION_STATE,
  pickPageMotion,
  reduceMotion
} from '../lib/pageTransition';
import type { MotionState } from '../lib/pageTransition';

const routes = {
  card: { name: 'card' } as const,
  scenes: { name: 'scenes', season: 'winter' } as const
};

function started(motion?: (typeof PAGE_MOTION.choices)[number]): MotionState {
  return reduceMotion(INITIAL_MOTION_STATE, {
    type: 'start',
    from: routes.card,
    to: routes.scenes,
    dayDirection: 'none',
    ...(motion ? { motion } : {})
  });
}

describe('pickPageMotion', () => {
  it('只在四种已配置形态中存在', () => {
    for (const roll of [0, 0.2499, 0.25, 0.5, 0.7499, 0.75, 0.9999]) {
      expect(PAGE_MOTION.choices).toContain(pickPageMotion(null, () => roll));
    }
  });

  it('有上一次时绝不连续重复', () => {
    for (const previous of PAGE_MOTION.choices) {
      for (const roll of [0, 0.2, 0.4, 0.6, 0.8, 0.9999]) {
        const next = pickPageMotion(previous, () => roll);
        expect(next).not.toBe(previous);
        expect(PAGE_MOTION.choices).toContain(next);
      }
    }
  });

  it('越界与无效随机值不会返回空值', () => {
    expect(pickPageMotion('veil', () => -1)).toBe(PAGE_MOTION.choices[1]);
    expect(pickPageMotion('veil', () => 1)).toBe(PAGE_MOTION.choices.at(-1));
    expect(pickPageMotion('veil', () => Number.NaN)).toBe(PAGE_MOTION.choices[1]);
    expect(pickPageMotion('veil', () => Number.POSITIVE_INFINITY)).toBe(PAGE_MOTION.choices[1]);
  });
});

describe('reduceMotion', () => {
  it('依次经过盖合、绘制屏障、揭开，再回到空闲', () => {
    const covering = started();
    const active = covering.active;
    expect(active?.stage).toBe('covering');
    expect(active?.token).toBe(1);
    expect(covering.lastMotion).toBe(active?.motion);

    const painting = reduceMotion(covering, { type: 'cover-end', token: active!.token });
    expect(painting.active?.stage).toBe('painting');

    const revealing = reduceMotion(painting, { type: 'paint-end', token: active!.token });
    expect(revealing.active?.stage).toBe('revealing');

    const idle = reduceMotion(revealing, { type: 'reveal-end', token: active!.token });
    expect(idle.active).toBeNull();
    expect(idle.lastMotion).toBe(active?.motion);
    expect(idle.nextToken).toBe(1);
  });

  it('进行中不接受第二次 start', () => {
    const state = started('veil');
    expect(
      reduceMotion(state, {
        type: 'start',
        from: routes.card,
        to: routes.scenes,
        dayDirection: 'none',
        motion: 'iris'
      })
    ).toBe(state);
  });

  it('过期 token 与跳跃阶段的回调全部丢弃', () => {
    const covering = started('veil');
    expect(reduceMotion(covering, { type: 'cover-end', token: 99 })).toBe(covering);
    expect(reduceMotion(covering, { type: 'paint-end', token: 1 })).toBe(covering);
    expect(reduceMotion(covering, { type: 'reveal-end', token: 1 })).toBe(covering);

    const painting = reduceMotion(covering, { type: 'cover-end', token: 1 });
    expect(reduceMotion(painting, { type: 'cover-end', token: 1 })).toBe(painting);
    expect(reduceMotion(painting, { type: 'reveal-end', token: 1 })).toBe(painting);
  });

  it('取消会撤掉当前交接，但保留已抽过的形态与递增令牌', () => {
    const state = started('iris');
    const cancelled = reduceMotion(state, { type: 'cancel' });
    expect(cancelled.active).toBeNull();
    expect(cancelled.lastMotion).toBe('iris');
    expect(cancelled.nextToken).toBe(1);

    const next = reduceMotion(cancelled, {
      type: 'start',
      from: routes.card,
      to: routes.scenes,
      dayDirection: 'none',
      random: () => 0
    });
    expect(next.active?.token).toBe(2);
    expect(next.active?.motion).not.toBe('iris');
  });

  it('start 在未指定形态时使用注入的随机源', () => {
    const state = reduceMotion(INITIAL_MOTION_STATE, {
      type: 'start',
      from: routes.card,
      to: routes.scenes,
      dayDirection: 'none',
      random: () => 0.9999
    });
    expect(state.active?.motion).toBe(PAGE_MOTION.choices.at(-1));
  });
});
