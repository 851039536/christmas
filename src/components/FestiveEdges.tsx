import { useMemo } from 'react';
import { cssVars } from '../lib/styles';
import { hashSeed, mulberry32 } from '../lib/random';
import { snowflakePath, sparklePath, starPath } from '../lib/sceneKit';
import { SWAG_VIEW, VINE_VIEW, buildSwag, buildVine } from '../lib/festiveDecor';
import type { EdgeMotifKind } from '../lib/festiveDecor';

interface Props {
  seed: number;
}

interface Curve {
  points: readonly [number, number, number, number, number, number, number, number];
  d: string;
  count: number;
}

/** 左上角松枝的三条主枝（右侧由 CSS 镜像复用） */
const CURVES: readonly Curve[] = [
  {
    points: [-12, 4, 56, 26, 164, 18, 298, 82],
    d: 'M-12 4C56 26 164 18 298 82',
    count: 13
  },
  {
    points: [58, 24, 106, 10, 158, 2, 226, 10],
    d: 'M58 24C106 10 158 2 226 10',
    count: 8
  },
  {
    points: [112, 28, 150, 58, 206, 92, 262, 136],
    d: 'M112 28C150 58 206 92 262 136',
    count: 9
  }
];

const HANGERS = [
  { x: 92, y: 74, len: 30, r: 8.5, tone: 'gold', kind: 'ball' },
  { x: 184, y: 92, len: 42, r: 10.5, tone: 'berry', kind: 'ball' },
  { x: 250, y: 122, len: 22, r: 6, tone: 'gold', kind: 'star' }
] as const;

const SPARKS = [
  { x: 54, y: 96, r: 5, delay: -0.4 },
  { x: 138, y: 52, r: 4, delay: -1.7 },
  { x: 230, y: 150, r: 5.5, delay: -2.6 },
  { x: 294, y: 112, r: 3.6, delay: -3.4 },
  { x: 20, y: 54, r: 3.4, delay: -2.1 }
] as const;

function cubicPoint(c: Curve, t: number): { x: number; y: number; tx: number; ty: number } {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = c.points;
  const u = 1 - t;
  const x = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
  const y = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
  const tx = 3 * u * u * (x1 - x0) + 6 * u * t * (x2 - x1) + 3 * t * t * (x3 - x2);
  const ty = 3 * u * u * (y1 - y0) + 6 * u * t * (y2 - y1) + 3 * t * t * (y3 - y2);
  const len = Math.hypot(tx, ty) || 1;
  return { x, y, tx: tx / len, ty: ty / len };
}

const r1 = (value: number): number => Math.round(value * 10) / 10;
const r2 = (value: number): number => Math.round(value * 100) / 100;

/** 边缘挂饰的线稿路径：雪花 / 四角星芒 / 五角星 */
function edgeMotifPath(kind: EdgeMotifKind, size: number): string {
  if (kind === 'snow') return snowflakePath(0, 0, size * 0.55);
  if (kind === 'spark') return sparklePath(0, 0, size * 0.55);
  return starPath(0, 0, size * 0.62, size * 0.26, 5);
}

interface Sprig {
  needles: { x1: number; y1: number; x2: number; y2: number }[];
  bulbs: { x: number; y: number; delay: number }[];
  dust: { x: number; y: number; size: number; drift: number; delay: number; dur: number }[];
}

function buildSprig(seed: number): Sprig {
  const rng = mulberry32(hashSeed(seed ^ 0x7e57e4));
  const needles: Sprig['needles'] = [];
  const bulbs: Sprig['bulbs'] = [];

  CURVES.forEach((curve, curveIndex) => {
    for (let j = 0; j < curve.count; j++) {
      const t = 0.07 + ((j + 0.5) / curve.count) * 0.86;
      const point = cubicPoint(curve, t);
      const nx = -point.ty;
      const ny = point.tx;
      const baseLen = curveIndex === 0 ? 15 : 12;
      for (const side of [-1, 1]) {
        const length = baseLen * (0.7 + rng() * 0.42);
        needles.push({
          x1: r1(point.x),
          y1: r1(point.y),
          x2: r1(point.x + point.tx * length * 0.4 + nx * side * length * 0.86),
          y2: r1(point.y + point.ty * length * 0.4 + ny * side * length * 0.86)
        });
      }
      if ((curveIndex === 0 && j % 2 === 0) || (curveIndex > 0 && j % 3 === 1)) {
        bulbs.push({
          x: r1(point.x),
          y: r1(point.y + 4),
          delay: -r2(rng() * 3)
        });
      }
    }
  });

  const dust = Array.from({ length: 14 }, () => ({
    x: 3 + rng() * 94,
    y: 8 + rng() * 88,
    size: 1.6 + rng() * 2.2,
    drift: (rng() - 0.5) * 5,
    delay: -rng() * 16,
    dur: 11 + rng() * 8
  }));

  return { needles, bulbs, dust };
}

/**
 * 冬季故事页桌面专属边缘装饰（≥1024px）：
 * 左上 / 右上各一段松枝、暖灯与垂挂彩球，≥1200px 两侧垂藤松枝与底部松枝灯串，
 * 底部两角雪堆（≥1280px）与缓慢飘落的金尘。
 * 纯装饰层，位于主景之下（z-index: 1），不接收指针事件；移动端由 CSS 隐藏。
 */
export function FestiveEdges({ seed }: Props) {
  const sprig = useMemo(() => buildSprig(seed), [seed]);
  const vine = useMemo(() => buildVine(seed), [seed]);
  const swag = useMemo(() => buildSwag(seed), [seed]);

  return (
    <div className="edges" aria-hidden="true">
      <div className="edges__dust">
        {sprig.dust.map((flake, index) => (
          <i
            key={index}
            className="edges__flake"
            style={cssVars({
              '--dust-x': `${r2(flake.x)}%`,
              '--dust-y': `${r2(flake.y)}%`,
              '--dust-size': `${r2(flake.size)}px`,
              '--dust-drift': `${r2(flake.drift)}px`,
              '--dust-delay': `${r2(flake.delay)}s`,
              '--dust-dur': `${r2(flake.dur)}s`
            })}
          />
        ))}
      </div>

      {(['left', 'right'] as const).map((side) => (
        <svg
          key={side}
          className={`edges__corner edges__corner--${side}`}
          viewBox="-20 -20 360 230"
          fill="none"
          focusable="false"
        >
          <g className="edges__bough">
            {CURVES.map((curve, index) => (
              <path key={index} className="edges__stem" d={curve.d} />
            ))}
            {sprig.needles.map((needle, index) => (
              <path
                key={index}
                className="edges__needle"
                d={`M${needle.x1} ${needle.y1}L${needle.x2} ${needle.y2}`}
              />
            ))}
          </g>

          {sprig.bulbs.map((bulb, index) => (
            <g
              key={index}
              className="edges__bulb"
              style={cssVars({ '--edge-delay': `${bulb.delay}s` })}
            >
              <circle className="edges__bulb-halo" cx={bulb.x} cy={bulb.y} r="6" />
              <circle className="edges__bulb-core" cx={bulb.x} cy={bulb.y} r="2.1" />
            </g>
          ))}

          {HANGERS.map((hanger, index) => (
            <g
              key={index}
              className="edges__hanger"
              style={cssVars({ '--hang-delay': `${r2(-(index * 0.9 + 0.3))}s` })}
            >
              <line x1={hanger.x} y1={hanger.y} x2={hanger.x} y2={hanger.y + hanger.len} />
              {hanger.kind === 'ball' ? (
                <>
                  <rect
                    className="edges__cap"
                    x={hanger.x - 2.4}
                    y={hanger.y + hanger.len - 2}
                    width="4.8"
                    height="5.4"
                    rx="1.2"
                  />
                  <circle
                    className={`edges__bauble is-${hanger.tone}`}
                    cx={hanger.x}
                    cy={hanger.y + hanger.len + hanger.r * 0.42}
                    r={hanger.r}
                  />
                  <circle
                    className="edges__shine"
                    cx={hanger.x - hanger.r * 0.32}
                    cy={hanger.y + hanger.len + hanger.r * 0.12}
                    r={hanger.r * 0.24}
                  />
                </>
              ) : (
                <path
                  className="edges__bauble-star"
                  d={starPath(hanger.x, hanger.y + hanger.len + 7, 7.6, 3.2, 5)}
                />
              )}
            </g>
          ))}

          {SPARKS.map((spark, index) => (
            <path
              key={index}
              className="edges__spark"
              d={sparklePath(spark.x, spark.y, spark.r)}
              style={cssVars({ '--edge-delay': `${spark.delay}s` })}
            />
          ))}
        </svg>
      ))}

      {/* 两侧垂藤松枝：1200–1699px 填补外缘留白，≥1700px 让位给两翼线稿 */}
      {(['left', 'right'] as const).map((side) => (
        <svg
          key={`vine-${side}`}
          className={`edges__vine edges__vine--${side}`}
          viewBox={`0 0 ${VINE_VIEW.width} ${VINE_VIEW.height}`}
          fill="none"
          focusable="false"
        >
          <g className="edges__vine-bough">
            <path className="edges__stem" d={vine.stem} />
            {vine.needles.map((needle, index) => (
              <path
                key={index}
                className="edges__needle"
                d={`M${needle.x1} ${needle.y1}L${needle.x2} ${needle.y2}`}
              />
            ))}
            {vine.bulbs.map((bulb, index) => (
              <g
                key={index}
                className="edges__bulb"
                style={cssVars({ '--edge-delay': `${bulb.delay}s` })}
              >
                <circle className="edges__bulb-halo" cx={bulb.x} cy={bulb.y} r="5" />
                <circle className="edges__bulb-core" cx={bulb.x} cy={bulb.y} r="1.8" />
              </g>
            ))}
            {vine.motifs.map((motif, index) => (
              <g key={index} transform={`translate(${motif.x} ${motif.y}) rotate(${motif.rotate})`}>
                <g
                  className={`edges__motif edges__motif--${motif.tone} edges__motif--${motif.kind}`}
                  style={cssVars({ '--edge-delay': `${motif.delay}s` })}
                >
                  <path d={edgeMotifPath(motif.kind, motif.size)} />
                </g>
              </g>
            ))}
          </g>
        </svg>
      ))}

      {/* 底部松枝灯串：横跨两角雪堆之间的弧形松枝与垂挂小饰 */}
      <svg
        className="edges__swag"
        viewBox={`0 0 ${SWAG_VIEW.width} ${SWAG_VIEW.height}`}
        fill="none"
        focusable="false"
      >
        <g className="edges__swag-bough">
          {swag.stems.map((stem, index) => (
            <path
              key={index}
              className={index === 0 ? 'edges__stem' : 'edges__stem edges__stem--soft'}
              d={stem}
            />
          ))}
          {swag.needles.map((needle, index) => (
            <path
              key={index}
              className="edges__needle"
              d={`M${needle.x1} ${needle.y1}L${needle.x2} ${needle.y2}`}
            />
          ))}
          {swag.bulbs.map((bulb, index) => (
            <g
              key={index}
              className="edges__bulb"
              style={cssVars({ '--edge-delay': `${bulb.delay}s` })}
            >
              <circle className="edges__bulb-halo" cx={bulb.x} cy={bulb.y} r="4.4" />
              <circle className="edges__bulb-core" cx={bulb.x} cy={bulb.y} r="1.6" />
            </g>
          ))}
          {swag.motifs.map((motif, index) => (
            <g key={index}>
              <line
                className="edges__thread"
                x1={motif.x}
                y1={motif.y}
                x2={motif.x}
                y2={motif.y + motif.hang}
              />
              <g
                transform={`translate(${motif.x} ${motif.y + motif.hang}) rotate(${motif.rotate})`}
              >
                <g
                  className={`edges__motif edges__motif--${motif.tone} edges__motif--${motif.kind}`}
                  style={cssVars({ '--edge-delay': `${motif.delay}s` })}
                >
                  <path d={edgeMotifPath(motif.kind, motif.size)} />
                </g>
              </g>
            </g>
          ))}
        </g>
      </svg>

      {(['left', 'right'] as const).map((side) => (
        <svg
          key={side}
          className={`edges__drift edges__drift--${side}`}
          viewBox="0 0 360 130"
          fill="none"
          focusable="false"
        >
          <path
            className="edges__drift-fill"
            d="M0 130V96C58 82 122 92 182 106C246 120 306 122 360 130Z"
          />
          <path
            className="edges__drift-line"
            d="M0 96C58 82 122 92 182 106C246 120 306 122 360 130"
          />
          <path className="edges__drift-line" d="M34 106C78 100 118 106 154 114" />
        </svg>
      ))}
    </div>
  );
}
