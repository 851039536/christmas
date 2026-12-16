import type { RefObject } from 'react';

export function BackgroundCanvas({ canvasRef }: { canvasRef: RefObject<HTMLCanvasElement | null> }) {
  return <canvas className="bg-canvas" ref={canvasRef} aria-hidden="true" />;
}
