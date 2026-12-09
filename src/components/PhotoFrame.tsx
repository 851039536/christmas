import { useEffect, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { pad } from '../lib/photos';
import { cssVars } from '../lib/styles';
import type { FramePlacement } from '../types';

type Status = 'idle' | 'ok' | 'error';

interface Props {
  index: number;
  src: string;
  placement?: FramePlacement;
  onPick: (index: number) => void;
  onStatus: (index: number, ok: boolean) => void;
}

export function PhotoFrame({ index, src, placement, onPick, onStatus }: Props) {
  const [status, setStatus] = useState<Status>('idle');

  useEffect(() => {
    setStatus('idle');
    onStatus(index, false);
  }, [src, index, onStatus]);

  const style: CSSProperties | undefined = placement
    ? {
        width: placement.size,
        left: placement.x,
        top: placement.y,
        ...cssVars({
          '--rot': `${placement.rot.toFixed(1)}deg`,
          '--fx': `${placement.fx}px`,
          '--fy': `${placement.fy}px`,
          '--bob': `${placement.bob.toFixed(2)}s`,
          '--d': `${placement.delay.toFixed(2)}s`
        })
      }
    : undefined;

  const className = ['frame', status === 'ok' ? 'has-img' : '', status === 'error' ? 'is-missing' : '']
    .filter(Boolean)
    .join(' ');

  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      onPick(index);
    }
  };

  return (
    <figure
      className={className}
      data-i={index}
      style={style}
      role="button"
      tabIndex={0}
      aria-label={`照片 ${pad(index + 1)}，点击替换`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onPick(index);
      }}
      onKeyDown={handleKeyDown}
    >
      <div className="frame__bob">
        <div className="frame__circle">
          <div className="frame__inner">
            <img
              alt=""
              src={src || undefined}
              onLoad={() => {
                setStatus('ok');
                onStatus(index, true);
              }}
              onError={() => {
                setStatus('error');
                onStatus(index, false);
              }}
            />
            <span className="frame__ph">&#43;</span>
          </div>
        </div>
        <figcaption>{pad(index + 1)}</figcaption>
      </div>
    </figure>
  );
}
