/** 主景生成的小工具：全部是纯函数，只依赖传入的 rng */

/** [min, max] 区间的定点小数 */
export function range(rng: () => number, min: number, max: number, digits = 1): number {
  const value = min + rng() * (max - min);
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** 以概率 p 返回 true */
export function chance(rng: () => number, p: number): boolean {
  return rng() < p;
}

/** 圆形路径（用两段弧，便于描线动画） */
export function circlePath(cx: number, cy: number, r: number): string {
  return `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;
}

/** 椭圆路径（两段弧），用于荷叶、水面等 */
export function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
}

/** 多角星路径 */
export function starPath(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  points = 5,
  rotation = -Math.PI / 2
): string {
  const parts: string[] = [];
  const total = points * 2;
  for (let i = 0; i < total; i++) {
    const angle = rotation + (i / total) * Math.PI * 2;
    const radius = i % 2 === 0 ? outer : inner;
    const x = (cx + Math.cos(angle) * radius).toFixed(2);
    const y = (cy + Math.sin(angle) * radius).toFixed(2);
    parts.push(`${i === 0 ? 'M' : 'L'}${x} ${y}`);
  }
  return `${parts.join('')}Z`;
}

/** 四角闪光 */
export function sparklePath(cx: number, cy: number, r: number): string {
  const k = r * 0.28;
  return `M${cx} ${cy - r}Q${cx + k} ${cy - k} ${cx + r} ${cy}Q${cx + k} ${cy + k} ${cx} ${cy + r}Q${cx - k} ${cy + k} ${cx - r} ${cy}Q${cx - k} ${cy - k} ${cx} ${cy - r}Z`;
}

/** 六出雪花：三条交叉线 + 短分叉 */
export function snowflakePath(cx: number, cy: number, r: number): string {
  const arms: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const ex = cx + ux * r;
    const ey = cy + uy * r;
    arms.push(`M${cx.toFixed(1)} ${cy.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`);
    const bx = cx + ux * r * 0.62;
    const by = cy + uy * r * 0.62;
    const nx = -uy;
    const ny = ux;
    const fork = r * 0.28;
    arms.push(
      `M${bx.toFixed(1)} ${by.toFixed(1)}L${(bx + ux * fork + nx * fork).toFixed(1)} ${(
        by +
        uy * fork +
        ny * fork
      ).toFixed(1)}`
    );
    arms.push(
      `M${bx.toFixed(1)} ${by.toFixed(1)}L${(bx + ux * fork - nx * fork).toFixed(1)} ${(
        by +
        uy * fork -
        ny * fork
      ).toFixed(1)}`
    );
  }
  return arms.join('');
}

/** 三瓣小花路径（装饰性，用于 pop 模式） */
export function flowerPath(r: number): string {
  return [
    `M0 0C${-r} ${-r} ${-r} ${-r * 1.9} 0 ${-r * 1.9}C${r} ${-r * 1.9} ${r} ${-r} 0 0Z`,
    `M0 0C${r} ${-r * 0.2} ${r * 1.8} ${-r * 0.8} ${r * 1.5} ${-r * 1.6}C${r * 0.7} ${-r * 1.9} ${r * 0.2} ${-r * 0.8} 0 0Z`,
    `M0 0C${-r} ${-r * 0.2} ${-r * 1.8} ${-r * 0.8} ${-r * 1.5} ${-r * 1.6}C${-r * 0.7} ${-r * 1.9} ${-r * 0.2} ${-r * 0.8} 0 0Z`
  ].join('');
}

/** 叶形路径：从原点向上生长的单片叶子 */
export function leafPath(length: number, width: number): string {
  return `M0 0C${-width} ${-length * 0.35} ${-width} ${-length * 0.75} 0 ${-length}C${width} ${-length * 0.75} ${width} ${-length * 0.35} 0 0Z`;
}

/** 小草丛路径，根部在 (x, 428) */
export function grassTuft(x: number, height: number, lean = 0): string {
  const base = 428;
  return `M${x} ${base}q${2 + lean} ${-height * 0.6} ${6 + lean} ${-height}M${x + 6} ${base}q${1} ${-height * 0.5} ${4} ${-height * 0.78}`;
}
