import type { FramePlacement } from '../types';
import { PhotoFrame } from './PhotoFrame';

interface Props {
  sources: string[];
  placements: FramePlacement[];
  onPick: (index: number) => void;
  onStatus: (index: number, ok: boolean) => void;
}

export function PhotoFrames({ sources, placements, onPick, onStatus }: Props) {
  return (
    <div className="frames" id="frames">
      {sources.map((src, i) => (
        <PhotoFrame
          key={i}
          index={i}
          src={src}
          placement={placements[i]}
          onPick={onPick}
          onStatus={onStatus}
        />
      ))}
    </div>
  );
}
