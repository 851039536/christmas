import { useCallback, useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';
import { MOBILE_BP, WIDE_BP } from '../config';
import { boxOf, layoutPhotos } from '../lib/layout';
import { hashSeed, mulberry32 } from '../lib/random';
import type { DayPlan, FramePlacement } from '../types';

/** 位置搜索与风格装饰用两条独立盐，互不牵动 */
const LAYOUT_SALT = 131;
const STYLE_SALT = 337;
/** 页眉下沿与页脚上沿的安全内缩（px） */
const HEAD_GAP = 8;
const FOOT_GAP = 10;

interface Options {
  plan: DayPlan;
  sceneRef: RefObject<SVGSVGElement | null>;
  headRef: RefObject<HTMLElement | null>;
  footRef: RefObject<HTMLElement | null>;
  wishRef: RefObject<HTMLElement | null>;
}

/**
 * 为当天这一页算一份照片布局：避开页眉、页脚与祝词，也不压主景。
 * 每次播放 / resize / 字体就绪时重算；位置与风格各自由日期种子决定，
 * 所以 resize 只改位置，形状 / 描边 / 入场方式不变。
 */
export function usePhotoLayouts({ plan, sceneRef, headRef, footRef, wishRef }: Options): {
  placements: FramePlacement[];
  relayout: () => void;
} {
  const [placements, setPlacements] = useState<FramePlacement[]>([]);
  const [layoutKey, setLayoutKey] = useState(0);
  const relayout = useCallback(() => setLayoutKey((key) => key + 1), []);

  useLayoutEffect(() => {
    const scene = sceneRef.current;
    const head = headRef.current;
    const foot = footRef.current;
    if (!scene || !head || !foot) return;

    const rect = scene.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const wish = wishRef.current?.getBoundingClientRect();
    const footTop =
      Math.min(foot.getBoundingClientRect().top, wish?.top ?? Number.POSITIVE_INFINITY) - FOOT_GAP;
    const mobile = window.innerWidth < MOBILE_BP;

    setPlacements(
      layoutPhotos({
        count: plan.photos.length,
        variant: plan.layout,
        W: window.innerWidth,
        H: window.innerHeight,
        headBottom: head.getBoundingClientRect().bottom + HEAD_GAP,
        footTop,
        box: boxOf(rect),
        anim: plan.anim,
        rng: mulberry32(hashSeed(plan.day.seed + LAYOUT_SALT)),
        styleRng: mulberry32(hashSeed(plan.day.seed + STYLE_SALT)),
        preferTop: mobile,
        compact: mobile,
        wide: !mobile && window.innerWidth >= WIDE_BP
      })
    );
  }, [plan, layoutKey, sceneRef, headRef, footRef, wishRef]);

  return { placements, relayout };
}
