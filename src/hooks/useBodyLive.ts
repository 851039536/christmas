import { useEffect, useRef } from 'react';

const CLASSES = ['live', 'scene-on'] as const;

/**
 * 单页只有「入场中 / 已入场」两态：挂载后把 live 与 scene-on 一起挂到 body，
 * CSS 动画契约保持不变。重播时先移除、强制回流、再加回，让动画从头播放。
 *
 * 不在卸载时移除这两个类：换页过渡期间旧页仍挂在 DOM 上，一旦提前摘类，
 * 旧页的标题 / 主景 / 相框会在淡出途中直接塌掉，也会掐断新页正在播放的动画。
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
