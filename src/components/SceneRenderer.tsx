import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';
import { cssVars } from '../lib/styles';
import { applyDrawLengths } from '../lib/svg';
import type { SceneDecor, SceneSpec } from '../lib/sceneSpec';
import { orderedDelay, relDelay } from '../lib/timing';
import type { AnimPreset, Season } from '../types';
import { DrawPath } from './DrawPath';
import { ScenePhoto } from './ScenePhoto';
import { SceneShapeView } from './SceneShapeView';

interface Props {
  svgRef: RefObject<SVGSVGElement | null>;
  season: Season;
  spec: SceneSpec;
  anim: AnimPreset;
  /** 与 spec.photos 槽位下标对齐的照片地址；缺省或空项显示槽位的回落图元 */
  photos?: readonly (string | null | undefined)[] | undefined;
}

function Decor({ decor }: { decor: SceneDecor }) {
  if (decor.mode === 'draw') {
    return (
      <g className={decor.className} transform={decor.transform}>
        {decor.shapes.map((shape, index) =>
          shape.d ? (
            <DrawPath
              key={index}
              d={shape.d}
              delay={decor.at + index * (decor.step ?? 0.08)}
              dur={shape.dur ?? 0.45}
              className={shape.className}
            />
          ) : null
        )}
      </g>
    );
  }

  const shapes = decor.shapes.map((shape, index) => <SceneShapeView key={index} shape={shape} />);
  return (
    <g className={decor.className} transform={decor.transform}>
      <g
        className={`scene-decor scene-decor--${decor.mode}`}
        style={cssVars({ '--enter-delay': relDelay(decor.at) })}
      >
        {decor.sway ? <g className={`scene-decor__sway sway--${decor.sway}`}>{shapes}</g> : shapes}
      </g>
    </g>
  );
}

export function SceneRenderer({ svgRef, season, spec, anim, photos }: Props) {
  useLayoutEffect(() => {
    if (svgRef.current) applyDrawLengths(svgRef.current);
  }, [svgRef, spec, anim]);

  const step = spec.lines.length > 9 ? 0.1 : 0.14;
  const transform = spec.flip ? 'translate(300,0) scale(-1,1)' : undefined;

  return (
    <svg
      className={`scene scene--${season}`}
      ref={svgRef}
      viewBox="0 0 300 470"
      role="img"
      aria-label={spec.label}
    >
      <g className="scene__art">
        <g transform={transform}>
          {spec.shadow && (
            <ellipse
              className="shadow"
              cx={spec.shadow.cx}
              cy={spec.shadow.cy}
              rx={spec.shadow.rx}
              ry={spec.shadow.ry}
            />
          )}
          {spec.fills?.map((fill, index) => (
            <path key={index} className={`fill-only ${fill.className ?? 'scene-fill'}`} d={fill.d} />
          ))}
        </g>

        {spec.photos && spec.photos.length > 0 && (
          <g className="g-photos">
            {spec.photos.map((slot, index) => (
              <ScenePhoto key={index} slot={slot} src={photos?.[index]} flip={Boolean(spec.flip)} />
            ))}
          </g>
        )}

        <g transform={transform}>
          <g className="g-lines">
            {spec.lines.map((line, index) => (
              <DrawPath
                key={index}
                d={line.d}
                dur={line.dur}
                className={line.className}
                delay={orderedDelay(index, spec.lines.length, anim.drawOrder, 2.0, step)}
              />
            ))}
          </g>

          {spec.decor?.map((decor, index) => <Decor key={index} decor={decor} />)}
        </g>
      </g>

      <line className="ground-ref" x1="0" y1="428" x2="300" y2="428" />
    </svg>
  );
}
