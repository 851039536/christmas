/**
 * 主景数据格式：模板只负责从种子生成纯数据（路径、点位、延迟），
 * 由 SceneRenderer 统一渲染为 SVG，样式与动效全部走 CSS。
 */

export interface SceneShape {
  tag: 'path' | 'circle' | 'ellipse' | 'line' | 'rect';
  /** path 用 */
  d?: string;
  /** circle / ellipse 用 */
  cx?: number;
  cy?: number;
  r?: number;
  rx?: number;
  ry?: number;
  /** line 用 */
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  /** rect 用 */
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  /** 附加样式类：gold / paper-fill / ribbon / soft-fill 等 */
  className?: string;
  /** draw 模式下该笔的时长（秒） */
  dur?: number;
}

export interface SceneLine {
  d: string;
  dur: number;
  className?: string;
}

export interface SceneFill {
  d: string;
  className?: string;
}

export type DecorMode = 'draw' | 'pop' | 'fade' | 'sun';
export type SwayKind =
  | 'bell'
  | 'blossom'
  | 'leaf'
  | 'grass'
  | 'gull'
  | 'cloud'
  | 'twinkle'
  | 'float'
  | 'spin';

export interface SceneDecor {
  /** 外层静态容器类名（可选） */
  className?: string;
  /** 外层静态变换，如 translate(...) scale(...) */
  transform?: string;
  /** 绝对时间轴（秒），渲染时减去主景基准 */
  at: number;
  mode: DecorMode;
  /** 持续微动画，可省略 */
  sway?: SwayKind;
  /** draw 模式下相邻笔画的时间差 */
  step?: number;
  shapes: SceneShape[];
}

export type ScenePhotoShape = 'circle' | 'rounded' | 'arch' | 'rect' | 'oval';

/**
 * 场景里的照片槽位：照片用 SVG <image> 渲染在场景坐标系内，
 * 由 clipPath 裁成指定形状；无照片或加载失败时显示 fallback 图元。
 * fallback / frame 的坐标都以槽位中心为原点，镜像场景时无需换算。
 */
export interface ScenePhotoSlot {
  /** 槽位中心（viewBox 坐标，未镜像） */
  cx: number;
  cy: number;
  width: number;
  height: number;
  shape: ScenePhotoShape;
  /** 静态旋转角度（度） */
  rotate?: number;
  /** 绝对入场时刻（秒），与 SceneDecor.at 共用时间轴 */
  at: number;
  mode?: DecorMode;
  /** 持续微动画，可省略 */
  sway?: SwayKind;
  /** 无照片或加载失败时的回落图元（局部坐标） */
  fallback?: SceneShape[];
  /** 有照片时叠加的框饰（挂绳、金圈、窗框、蝴蝶结等，局部坐标） */
  frame?: SceneShape[];
}

export interface SceneSpec {
  /** 无障碍描述，写实际画面内容 */
  label: string;
  /** 整体左右镜像（不影响地平线测量） */
  flip?: boolean;
  shadow?: { cx: number; cy: number; rx: number; ry: number };
  /** 静态底色块（不描线、不参与动效） */
  fills?: SceneFill[];
  /** 主描线，按 anim.drawOrder 排序绘制 */
  lines: SceneLine[];
  /** 装饰 / 配件 / 顶星等，自带绝对入场时间 */
  decor?: SceneDecor[];
  /** 照片槽位：渲染在底色之后、描线与装饰之前，让窗棂 / 花环 / 挂绳压在照片上 */
  photos?: ScenePhotoSlot[];
}

export type SceneBuilder = (rng: () => number) => SceneSpec;

/** 收集所有路径字符串（含照片槽位的回落与框饰），供测试检查数值是否有限 */
export function collectPathStrings(spec: SceneSpec): string[] {
  const paths: string[] = [];
  spec.fills?.forEach((fill) => paths.push(fill.d));
  spec.lines.forEach((line) => paths.push(line.d));
  spec.decor?.forEach((decor) => {
    decor.shapes.forEach((shape) => {
      if (shape.d) paths.push(shape.d);
    });
  });
  spec.photos?.forEach((slot) => {
    slot.fallback?.forEach((shape) => {
      if (shape.d) paths.push(shape.d);
    });
    slot.frame?.forEach((shape) => {
      if (shape.d) paths.push(shape.d);
    });
  });
  return paths;
}
