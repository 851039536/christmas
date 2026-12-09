import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';
import { TIMELINE } from '../config';
import { applyDrawLengths } from '../lib/svg';
import { cssVars } from '../lib/styles';
import { relDelay } from '../lib/timing';
import { DrawCircle, DrawPath } from './DrawPath';

const ORNAMENTS: ReadonlyArray<readonly [number, number, number]> = [
  [149.6, 76.5, 2.2],
  [133, 130.2, 3],
  [150.7, 130.2, 2.3],
  [168.7, 130.2, 3],
  [115, 215.1, 2.3],
  [151.4, 215.1, 3],
  [188.5, 215.1, 2.3],
  [98, 300, 3],
  [152.1, 300, 2.3],
  [207.2, 300, 3],
  [61.6, 341, 2.3],
  [238.4, 341, 3]
];

const TREE_OUTLINE =
  'M150 24Q140.5 81 116 116Q105.9 166.8 80 198Q70.5 248.8 46 280Q37.6 330.8 16 362L284 362Q262.4 330.8 254 280Q229.5 248.8 220 198Q194.1 166.8 184 116Q159.5 81 150 24Z';

const STAR_PATH =
  'M150 0.5L153.7 10.3L164.2 10.7L155.9 17.2L158.8 27.2L150 21.3L141.2 27.2L144.1 17.2L135.8 10.7L146.3 10.3Z';

interface Props {
  svgRef: RefObject<SVGSVGElement | null>;
}

export function TreeScene({ svgRef }: Props) {
  useLayoutEffect(() => {
    if (svgRef.current) applyDrawLengths(svgRef.current);
  }, [svgRef]);

  return (
    <div className="tree-wrap">
      <svg className="tree" ref={svgRef} viewBox="0 0 300 470" role="img" aria-label="圣诞树">
        <ellipse className="shadow" cx="150" cy="428" rx="88" ry="5" />
        <path className="tree-fill" d={TREE_OUTLINE} />

        <g className="g-lines">
          <DrawPath delay={2} dur={1.7} d={TREE_OUTLINE} />
          <DrawPath delay={2.55} dur={0.7} d="M139.5 71Q150 74.5 160.5 71" />
          <DrawPath delay={2.68} dur={0.8} d="M116 116Q150 130 184 116" />
          <DrawPath delay={2.82} dur={0.9} d="M80 198Q150 216 220 198" />
          <DrawPath delay={2.96} dur={1} d="M46 280Q150 302 254 280" />
          <DrawPath delay={3.5} dur={0.5} d="M146 362V424M154 362V424" />
        </g>

        <g className="g-orn">
          {ORNAMENTS.map(([cx, cy, r], i) => (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={r}
              style={cssVars({
                '--d': relDelay(TIMELINE.tree.ornStart + i * TIMELINE.tree.ornStep)
              })}
            />
          ))}
        </g>

        {/* 铃铛 */}
        <g className="bell" transform="translate(118,0)">
          <DrawPath delay={3.3} dur={0.35} d="M0 288V294" />
          <DrawPath delay={3.34} dur={0.5} className="paper-fill" d="M-9 310C-9 298 -5 294 0 294C5 294 9 298 9 310Z" />
          <DrawPath delay={3.42} dur={0.35} d="M-11 310H11" />
          <DrawCircle delay={3.46} dur={0.3} className="paper-fill" cx={0} cy={313} r={2.2} />
        </g>
        <g className="bell" transform="translate(186,0)">
          <DrawPath delay={3.44} dur={0.35} d="M0 286V292" />
          <DrawPath delay={3.48} dur={0.5} className="paper-fill" d="M-9 308C-9 296 -5 292 0 292C5 292 9 296 9 308Z" />
          <DrawPath delay={3.56} dur={0.35} d="M-11 308H11" />
          <DrawCircle delay={3.6} dur={0.3} className="paper-fill" cx={0} cy={311} r={2.2} />
        </g>

        {/* 礼物 */}
        <g className="gift">
          <DrawPath delay={3.72} dur={0.6} className="paper-fill" d="M58 386H120V428H58Z" />
          <DrawPath delay={3.94} dur={0.45} className="ribbon" d="M89 386V428" />
          <DrawPath delay={3.98} dur={0.45} className="ribbon" d="M58 400H120" />
          <DrawPath delay={4.04} dur={0.45} d="M89 386C80 375 70 383 84 386.6" />
          <DrawPath delay={4.07} dur={0.45} d="M89 386C98 375 108 383 94 386.6" />
        </g>
        <g className="gift">
          <DrawPath delay={3.98} dur={0.55} className="paper-fill" d="M174 396H230V428H174Z" />
          <DrawPath delay={4.18} dur={0.4} className="ribbon" d="M202 396V428" />
          <DrawPath delay={4.22} dur={0.4} className="ribbon" d="M174 410H230" />
          <DrawPath delay={4.26} dur={0.4} d="M202 396C194 386 185 393 197 396.5" />
          <DrawPath delay={4.29} dur={0.4} d="M202 396C210 386 219 393 207 396.5" />
        </g>
        <g className="gift">
          <DrawPath delay={4.18} dur={0.5} className="paper-fill" d="M131 402H169V428H131Z" />
          <DrawPath delay={4.34} dur={0.35} className="ribbon" d="M150 402V428" />
          <DrawPath delay={4.38} dur={0.35} className="ribbon" d="M131 412H169" />
        </g>

        <path className="star" style={cssVars({ '--d': relDelay(TIMELINE.tree.star) })} d={STAR_PATH} />
      </svg>
    </div>
  );
}
