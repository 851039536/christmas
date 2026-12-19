import { useEffect } from 'react';

/**
 * 桌面细指针视差：把归一化指针位置（-1..1）写入根元素的 --parallax-x / --parallax-y，
 * 由 CSS 按层给边缘装饰与中央舞台做几像素的微移。触屏、粗指针与减少动效时不启用。
 */
export function usePointerParallax(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    const fine = window.matchMedia?.('(pointer: fine)').matches ?? false;
    if (!fine) return;

    const root = document.documentElement;
    let raf = 0;
    let x = 0;
    let y = 0;

    const apply = (): void => {
      raf = 0;
      root.style.setProperty('--parallax-x', x.toFixed(3));
      root.style.setProperty('--parallax-y', y.toFixed(3));
    };
    const schedule = (): void => {
      if (!raf) raf = window.requestAnimationFrame(apply);
    };
    const onMove = (event: PointerEvent): void => {
      if (event.pointerType === 'touch') return;
      x = Math.max(-1, Math.min(1, (event.clientX / window.innerWidth) * 2 - 1));
      y = Math.max(-1, Math.min(1, (event.clientY / window.innerHeight) * 2 - 1));
      schedule();
    };
    const onLeave = (): void => {
      x = 0;
      y = 0;
      schedule();
    };

    root.style.setProperty('--parallax-x', '0');
    root.style.setProperty('--parallax-y', '0');
    window.addEventListener('pointermove', onMove, { passive: true });
    root.addEventListener('pointerleave', onLeave);
    window.addEventListener('blur', onLeave);

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
      root.style.removeProperty('--parallax-x');
      root.style.removeProperty('--parallax-y');
    };
  }, [enabled]);
}
