import type { RefObject } from 'react';

export function BackgroundCanvas({ canvasRef }: { canvasRef: RefObject<HTMLCanvasElement | null> }) {
  return <canvas id="bg" ref={canvasRef} aria-hidden="true" />;
}
