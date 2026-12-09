import { useCallback, useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';
import { layoutFrames } from '../lib/layout';
import type { FramePlacement, TreeBox } from '../types';

interface Options {
  count: number;
  treeRef: RefObject<SVGSVGElement | null>;
  headRef: RefObject<HTMLElement | null>;
  footRef: RefObject<HTMLElement | null>;
}

/**
 * 相框布局：每次播放 / resize / 字体就绪时重算一次，
 * 结果写入 state，由 React 一次性渲染，不做逐帧计算。
 */
export function useFrameLayout({ count, treeRef, headRef, footRef }: Options): {
  placements: FramePlacement[];
  relayout: () => void;
} {
  const [placements, setPlacements] = useState<FramePlacement[]>([]);
  const [layoutKey, setLayoutKey] = useState(0);
  const relayout = useCallback(() => setLayoutKey((k) => k + 1), []);

  useLayoutEffect(() => {
    if (!count) {
      setPlacements([]);
      return;
    }
    const tree = treeRef.current;
    const head = headRef.current;
    const foot = footRef.current;
    if (!tree || !head || !foot) return;

    const tr = tree.getBoundingClientRect();
    if (!tr.width || !tr.height) return;

    const box: TreeBox = {
      left: tr.left,
      top: tr.top,
      right: tr.right,
      bottom: tr.bottom,
      width: tr.width,
      height: tr.height
    };

    setPlacements(
      layoutFrames({
        count,
        W: window.innerWidth,
        H: window.innerHeight,
        headBottom: head.getBoundingClientRect().bottom + 8,
        footTop: foot.getBoundingClientRect().top - 10,
        box,
        rng: Math.random
      })
    );
  }, [count, layoutKey, treeRef, headRef, footRef]);

  return { placements, relayout };
}
