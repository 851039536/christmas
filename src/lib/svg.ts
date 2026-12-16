/**
 * 给所有描线元素写入 --draw-len（stroke-dasharray 的长度）。
 * 元素尚未渲染或不可测量时回落到 600px，保证描线动画仍能跑完。
 */
export function applyDrawLengths(root: ParentNode): void {
  root.querySelectorAll<SVGGeometryElement>('.draw').forEach((el) => {
    let len: number;
    try {
      len = el.getTotalLength();
    } catch {
      len = 600;
    }
    el.style.setProperty('--draw-len', `${Math.ceil(len)}px`);
  });
}
