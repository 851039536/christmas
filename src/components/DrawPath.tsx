import { cssVars } from '../lib/styles';
import { relDelay } from '../lib/timing';

interface PathProps {
  d: string;
  delay: number;
  dur?: number;
  className?: string;
}

export function DrawPath({ d, delay, dur = 1.2, className }: PathProps) {
  return (
    <path
      className={className ? `draw ${className}` : 'draw'}
      style={cssVars({ '--d': relDelay(delay), '--dur': `${dur}s` })}
      d={d}
    />
  );
}

interface CircleProps {
  cx: number;
  cy: number;
  r: number;
  delay: number;
  dur?: number;
  className?: string;
}

export function DrawCircle({ cx, cy, r, delay, dur = 1.2, className }: CircleProps) {
  return (
    <circle
      className={className ? `draw ${className}` : 'draw'}
      style={cssVars({ '--d': relDelay(delay), '--dur': `${dur}s` })}
      cx={cx}
      cy={cy}
      r={r}
    />
  );
}
