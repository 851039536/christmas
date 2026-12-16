import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { PHOTO_SWAP, TIMELINE } from '../config';
import { pad2 } from '../lib/calendar';
import { cssVars } from '../lib/styles';
import type { FramePlacement } from '../types';

type Status = 'idle' | 'ok' | 'error';

/** 换图时的交叉淡入时长；同时写成 --photo-fade，与 frames.css 的 photoIn / photoOut 共用一份 */
const FADE_MS = PHOTO_SWAP.fadeMs;

interface Props {
  index: number;
  src: string;
  placement?: FramePlacement;
}

export function PhotoFrame({ index, src, placement }: Props) {
  const [status, setStatus] = useState<Status>('idle');
  const [pair, setPair] = useState<{ current: string; outgoing: string | null }>({
    current: src,
    outgoing: null
  });
  const imgRef = useRef<HTMLImageElement | null>(null);

  // 渲染期同步：src 变了就立刻把旧图留作淡出一层，不会出现一帧空框；
  // 同时把加载状态清回 idle，避免上一张的错误态让新图一上来就被隐藏
  if (pair.current !== src) {
    setPair({ current: src, outgoing: pair.current || null });
    setStatus('idle');
  }

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete) {
      setStatus(img.naturalWidth > 0 ? 'ok' : 'error');
    }
  }, [src]);

  // 旧图淡出结束后卸掉，图层始终只有一到两张
  useEffect(() => {
    if (!pair.outgoing) return;
    const timer = window.setTimeout(() => {
      setPair((prev) => (prev.outgoing === pair.outgoing ? { ...prev, outgoing: null } : prev));
    }, FADE_MS);
    return () => window.clearTimeout(timer);
  }, [pair.outgoing]);

  if (!placement) return null;

  const style: CSSProperties = {
    width: placement.size,
    left: placement.x,
    top: placement.y,
    ...cssVars({
      '--frame-rot': `${placement.rot.toFixed(1)}deg`,
      '--frame-x': `${placement.fx}px`,
      '--frame-y': `${placement.fy}px`,
      '--frame-bob': `${placement.bob.toFixed(2)}s`,
      '--frame-fade': `${FADE_MS}ms`,
      '--enter-delay': `${(placement.delay + TIMELINE.photos).toFixed(2)}s`
    })
  };

  const className = [
    'frame',
    status === 'ok' ? 'has-img' : '',
    status === 'error' ? 'is-missing' : ''
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <figure
      className={className}
      data-shape={placement.shape}
      data-finish={placement.finish}
      data-tape={placement.tape}
      data-filter={placement.filter}
      data-reveal={placement.reveal}
      data-caption={placement.caption}
      data-shadow={placement.shadow}
      style={style}
      aria-hidden="true"
    >
      <div className="frame__bob">
        <div className="frame__shape">
          {pair.outgoing && (
            <img key={pair.outgoing} className="is-out" alt="" src={pair.outgoing} loading="lazy" />
          )}
          <img
            key={pair.current}
            ref={imgRef}
            className="is-in"
            alt=""
            src={pair.current || undefined}
            loading="lazy"
            onLoad={() => setStatus('ok')}
            onError={() => setStatus('error')}
          />
          <span className="frame__ph">&#43;</span>
        </div>
        <figcaption>{pad2(index + 1)}</figcaption>
      </div>
    </figure>
  );
}
