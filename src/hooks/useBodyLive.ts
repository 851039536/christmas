import { useEffect, useRef } from 'react';

const CLASSES = ['live', 'scene-on'] as const;

/**
 * 单页只有「入场中 / 已入场」两态：挂载后把 live 与 scene-on 一起挂到 body，
 * CSS 动画契约保持不变。重播时先移除、强制回流、再加回，让动画从头播放。
 *
 * 不在卸载时移除这两个类：旧页退出 DOM 后类仍可留给下一张贺卡沿用，
 * 重播或新页需要重放时再由 runId 变化触发一次移除、回流与加回。
 * 类留在 body 上对日历页 / 管理页没有影响（没有匹配元素）。
 */
export function useBodyLive(runId: number): void {
  const lastRunIdRef = useRef(runId);

  useEffect(() => {
    const body = document.body;
    const force = runId !== lastRunIdRef.current;
    lastRunIdRef.current = runId;

    let reflowed = false;
    for (const cls of CLASSES) {
      if (!force && body.classList.contains(cls)) continue;
      body.classList.remove(cls);
      if (!reflowed) {
        void body.offsetWidth;
        reflowed = true;
      }
      body.classList.add(cls);
    }
  }, [runId]);
}
