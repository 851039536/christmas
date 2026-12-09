/**
 * 给所有描线元素写入 --len（stroke-dasharray 的长度）。
 * path 支持 getTotalLength，circle 等不支持时回落到 600px。
 */
export function applyDrawLengths(root: ParentNode): void {
  root.querySelectorAll<SVGGeometryElement>('.draw').forEach((el) => {
    let len: number;
    try {
      len = el.getTotalLength();
    } catch {
      len = 600;
    }
    el.style.setProperty('--len', `${Math.ceil(len)}px`);
  });
}
