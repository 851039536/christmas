import { useEffect, useRef } from 'react';
import { CONFIG } from '../config';

const CLASSES = ['live', 'tree-on', 'frames-on', 'wish-on'] as const;

/**
 * 把幕状态同步到 body 的类上，保留 CSS 动画契约。
 * 规则与旧版 setFlag() 一致：需要开启时先移除、强制回流、再加回，
 * 这样同一个类再次出现时 CSS 动画会重新播放。
 * runId 变化（重播）时强制重启全部类。
 */
export function useBodyActClasses(index: number, started: boolean, runId: number): void {
  const lastRunId = useRef(runId);

  useEffect(() => {
    const body = document.body;
    const acts = CONFIG.acts;
    const act = acts[Math.max(0, Math.min(index, acts.length - 1))];
    body.dataset.act = act.id;

    const wanted: Record<(typeof CLASSES)[number], boolean> = {
      live: started,
      'tree-on': index >= 1,
      'frames-on': index >= 2,
      'wish-on': index >= 3
    };
    const force = runId !== lastRunId.current;
    lastRunId.current = runId;

    let reflowed = false;
    CLASSES.forEach((cls) => {
      const on = wanted[cls];
      const has = body.classList.contains(cls);
      if (on && (force || !has)) {
        body.classList.remove(cls);
        if (!reflowed) {
          void body.offsetWidth;
          reflowed = true;
        }
        body.classList.add(cls);
      } else if (!on && has) {
        body.classList.remove(cls);
      }
    });
  }, [index, started, runId]);
}
