import { cssVars } from '../lib/styles';
import type { AnimPreset, FramePlacement } from '../types';
import { PhotoFrame } from './PhotoFrame';

interface Props {
  photos: string[];
  anim: AnimPreset;
  placements: FramePlacement[];
}

/** 当天唯一的照片层：重播时由父组件换 key 重新挂载，重放入场动画 */
export function Photos({ photos, anim, placements }: Props) {
  if (!photos.length) return null;

  return (
    <div
      className="frames"
      style={cssVars({
        '--frame-dur': `${anim.floatDur}s`,
        '--frame-amp': `${anim.floatAmp}px`
      })}
    >
      {photos.map((src, index) => (
        <PhotoFrame key={index} index={index} src={src} placement={placements[index]} />
      ))}
    </div>
  );
}
