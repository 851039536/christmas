import type { SceneShape } from '../lib/sceneSpec';

/** 场景图元统一渲染：主景装饰与照片槽位的回落 / 框饰共用 */
export function SceneShapeView({ shape }: { shape: SceneShape }) {
  const cls = shape.className || undefined;
  if (shape.tag === 'circle') {
    return <circle className={cls} cx={shape.cx} cy={shape.cy} r={shape.r} />;
  }
  if (shape.tag === 'ellipse') {
    return <ellipse className={cls} cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} />;
  }
  if (shape.tag === 'line') {
    return <line className={cls} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} />;
  }
  if (shape.tag === 'rect') {
    return (
      <rect
        className={cls}
        x={shape.x}
        y={shape.y}
        width={shape.width}
        height={shape.height}
        rx={shape.rx}
      />
    );
  }
  return <path className={cls} d={shape.d} />;
}
