import { cssVars } from '../lib/styles';
import { relDelay } from '../lib/timing';

interface PathProps {
  d: string;
  delay: number;
  dur?: number;
  className?: string | undefined;
}

export function DrawPath({ d, delay, dur = 1.2, className }: PathProps) {
  return (
    <path
      className={className ? `draw ${className}` : 'draw'}
      style={cssVars({ '--enter-delay': relDelay(delay), '--draw-dur': `${dur}s` })}
      d={d}
    />
  );
}
