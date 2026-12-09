export type ActId = 'intro' | 'tree' | 'frames' | 'wish';

export interface Act {
  id: ActId;
  label: string;
  /** 自动停留毫秒数，0 表示停住 */
  auto: number;
}

export interface PhotoConfig {
  photoCount: number;
  photoPath: string;
  photoExt: string;
  photos: string[] | null;
  titleStep: number;
  treeBase: number;
  frameStep: number;
  acts: Act[];
}

export interface Star {
  x: number;
  y: number;
  r: number;
  o: number;
  ph: number;
  at: number;
  big: boolean;
}

export interface Dust {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  a: number;
  ph: number;
}

export interface Flake extends Dust {
  rot: number;
  at: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Halo {
  x: number;
  y: number;
  r: number;
}

export interface TreeBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface Deco {
  stars: Star[];
  dust: Dust[];
  flakes: Flake[];
  horizon: Point[];
  halo: Halo | null;
  treeBox: TreeBox | null;
  groundY: number;
}

export interface FramePlacement {
  x: number;
  y: number;
  size: number;
  /** 旋转角度（度） */
  rot: number;
  /** 入场位移（px） */
  fx: number;
  fy: number;
  /** 漂浮动画负延迟（秒） */
  bob: number;
  /** 入场延迟（秒） */
  delay: number;
}
