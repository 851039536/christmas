import { useEffect, useId, useState } from 'react';
import { PHOTO_SWAP } from '../config';
import { cssVars } from '../lib/styles';
import { relDelay } from '../lib/timing';
import type { ScenePhotoSlot, ScenePhotoShape } from '../lib/sceneSpec';
import { SceneShapeView } from './SceneShapeView';

/** 换图交叉淡入时长；与 frames.css 的 photoIn / photoOut 共用同一份数值 */
const FADE_MS = PHOTO_SWAP.fadeMs;

type Status = 'idle' | 'ok' | 'error';

interface Props {
  slot: ScenePhotoSlot;
  src?: string | null | undefined;
  /** 场景是否整体镜像：只镜像槽位位置与静态旋转，图片本身不镜像 */
  flip: boolean;
}

function ClipShape({
  shape,
  width,
  height
}: {
  shape: ScenePhotoShape;
  width: number;
  height: number;
}) {
  if (shape === 'circle') return <circle cx={0} cy={0} r={Math.min(width, height) / 2} />;
  if (shape === 'oval') return <ellipse cx={0} cy={0} rx={width / 2} ry={height / 2} />;
  if (shape === 'rounded') {
    return (
      <rect
        x={-width / 2}
        y={-height / 2}
        width={width}
        height={height}
        rx={Math.min(width, height) * 0.16}
      />
    );
  }
  if (shape === 'arch') {
    const r = width / 2;
    return (
      <path
        d={`M${-r} ${height / 2}V${-height / 2 + r}A${r} ${r} 0 0 1 ${r} ${-height / 2 + r}V${height / 2}Z`}
      />
    );
  }
  return <rect x={-width / 2} y={-height / 2} width={width} height={height} />;
}

/**
 * 场景内的照片槽位：照片直接画在 SVG 坐标系里（clipPath 裁形），
 * 随主景一起缩放 / 摆动；无照片、加载中或加载失败时显示手绘回落图元。
 */
export function ScenePhoto({ slot, src, flip }: Props) {
  const clipId = `sp-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const normalized = src ?? null;
  const [status, setStatus] = useState<Status>('idle');
  const [pair, setPair] = useState<{ current: string | null; outgoing: string | null }>({
    current: normalized,
    outgoing: null
  });

  // 渲染期同步：src 变了立刻把旧图留作淡出一层，并把加载状态清回 idle
  if (pair.current !== normalized) {
    setPair({ current: normalized, outgoing: normalized ? pair.current : null });
    setStatus('idle');
  }

  // 旧图淡出结束后卸掉，图层始终只有一到两张
  useEffect(() => {
    if (!pair.outgoing) return;
    const timer = window.setTimeout(() => {
      setPair((prev) => (prev.outgoing === pair.outgoing ? { ...prev, outgoing: null } : prev));
    }, FADE_MS);
    return () => window.clearTimeout(timer);
  }, [pair.outgoing]);

  const cx = flip ? 300 - slot.cx : slot.cx;
  const rot = slot.rotate ? (flip ? -slot.rotate : slot.rotate) : 0;
  const mode = slot.mode ?? 'pop';
  const w = slot.width;
  const h = slot.height;
  const showFrame = status === 'ok' || Boolean(pair.outgoing);
  const showFallback = status !== 'ok' && !pair.outgoing;
  const className = ['scene-decor', `scene-decor--${mode}`, 'scene-photo', status === 'ok' ? 'has-img' : '']
    .filter(Boolean)
    .join(' ');

  return (
    <g transform={`translate(${cx.toFixed(2)} ${slot.cy.toFixed(2)})`}>
      <g
        className={className}
        style={cssVars({
          '--enter-delay': relDelay(slot.at),
          '--photo-fade': `${FADE_MS}ms`
        })}
      >
        <g className={slot.sway ? `scene-decor__sway sway--${slot.sway}` : undefined}>
          <g transform={rot ? `rotate(${rot.toFixed(1)})` : undefined}>
            <defs>
              <clipPath id={clipId}>
                <ClipShape shape={slot.shape} width={w} height={h} />
              </clipPath>
            </defs>
            {showFallback &&
              slot.fallback?.map((shape, index) => <SceneShapeView key={index} shape={shape} />)}
            {pair.outgoing && (
              <image
                key={pair.outgoing}
                className="scene-photo__img is-out"
                href={pair.outgoing}
                x={-w / 2}
                y={-h / 2}
                width={w}
                height={h}
                preserveAspectRatio="xMidYMid slice"
                clipPath={`url(#${clipId})`}
              />
            )}
            {pair.current && (
              <image
                key={pair.current}
                className="scene-photo__img is-in"
                href={pair.current}
                x={-w / 2}
                y={-h / 2}
                width={w}
                height={h}
                preserveAspectRatio="xMidYMid slice"
                clipPath={`url(#${clipId})`}
                onLoad={() => setStatus('ok')}
                onError={() => setStatus('error')}
              />
            )}
            {showFrame && slot.frame?.map((shape, index) => <SceneShapeView key={index} shape={shape} />)}
          </g>
        </g>
      </g>
    </g>
  );
}
