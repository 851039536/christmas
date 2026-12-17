import { useMemo } from 'react';
import { cssVars } from '../lib/styles';
import { buildWingMotifs, WING_VIEW, wingMotifPath } from '../lib/wingDecor';
import type { Season } from '../types';

interface Props {
  season: Season;
  seed: number;
  /** card：春 / 夏 / 秋单页；story：冬季故事页外缘（只在超宽屏显示） */
  variant?: 'card' | 'story';
}

/** 串联八个装饰位的细虚线小径，让两翼像一条垂下的花枝 */
const TRAIL_LEFT =
  'M52 32C26 72 96 110 68 160C42 206 112 244 74 300C44 344 104 380 82 432';
const TRAIL_RIGHT =
  'M108 32C134 72 64 110 92 160C118 206 48 244 86 300C116 344 56 380 78 432';

/**
 * 桌面端两翼的季节线稿装饰：左右各一条静态线稿层，
 * 位于背景画布之上、主景与照片之下；<1024px 由 CSS 隐藏。
 * 外层 <g> 用 transform 属性定位，内层 <g> 单独承载 CSS 摆动/漂浮/闪烁，
 * 避免 CSS transform 覆盖 SVG 定位。
 */
export function WingDecor({ season, seed, variant = 'card' }: Props) {
  const motifs = useMemo(() => buildWingMotifs(season, seed), [season, seed]);

  return (
    <div
      className={`wings${variant === 'story' ? ' wings--story' : ''}`}
      data-season={season}
      aria-hidden="true"
    >
      {(['left', 'right'] as const).map((side) => (
        <svg
          key={side}
          className={`wings__side wings__side--${side}`}
          viewBox={`0 0 ${WING_VIEW.width} ${WING_VIEW.height}`}
          fill="none"
          focusable="false"
        >
          <path className="wings__trail" d={side === 'left' ? TRAIL_LEFT : TRAIL_RIGHT} />
          {motifs
            .filter((motif) => motif.side === side)
            .map((motif, index) => (
              <g
                key={index}
                className={`wing-motif wing-motif--${motif.kind} wing-motif--${motif.tone}`}
                transform={`translate(${motif.x} ${motif.y}) rotate(${motif.rotate})`}
                style={{ opacity: motif.opacity }}
              >
                <g
                  className={`wing-motif__inner wing-motif__inner--${motif.motion}`}
                  style={cssVars({
                    '--wing-delay': `${motif.delay}s`,
                    '--wing-dur': `${(5.2 + (index % 5) * 0.8).toFixed(1)}s`
                  })}
                >
                  <path d={wingMotifPath(motif.kind, motif.size)} />
                </g>
              </g>
            ))}
        </svg>
      ))}
    </div>
  );
}
