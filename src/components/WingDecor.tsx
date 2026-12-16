import { useMemo } from 'react';
import { buildWingMotifs, WING_VIEW, wingMotifPath } from '../lib/wingDecor';
import type { Season } from '../types';

interface Props {
  season: Season;
  seed: number;
}

/**
 * 春 / 夏 / 秋单页的桌面端翼角装饰：左右各一条静态线稿层，
 * 位于背景画布之上、主景与照片之下；<1024px 由 CSS 隐藏。
 */
export function WingDecor({ season, seed }: Props) {
  const motifs = useMemo(() => buildWingMotifs(season, seed), [season, seed]);

  return (
    <div className="wings" data-season={season} aria-hidden="true">
      {(['left', 'right'] as const).map((side) => (
        <svg
          key={side}
          className={`wings__side wings__side--${side}`}
          viewBox={`0 0 ${WING_VIEW.width} ${WING_VIEW.height}`}
          fill="none"
          focusable="false"
        >
          {motifs
            .filter((motif) => motif.side === side)
            .map((motif, index) => (
              <g
                key={index}
                className={`wing-motif wing-motif--${motif.kind} wing-motif--${motif.tone}`}
                transform={`translate(${motif.x} ${motif.y}) rotate(${motif.rotate})`}
                style={{ opacity: motif.opacity }}
              >
                <path d={wingMotifPath(motif.kind, motif.size)} />
              </g>
            ))}
        </svg>
      ))}
    </div>
  );
}
