import { useEffect, useRef } from 'react';

/**
 * 可滚动页面的顶部细进度条：监听所在 .page 滚动容器的滚动，
 * 把 0–1 的进度写进 --progress，由 CSS 用 scaleX 画成一条金色细线。
 * 同时监听容器自身与内容尺寸变化（筛选、月份切换后保持准确）。
 */
export function ScrollProgress() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    const scroller = bar.closest<HTMLElement>('.page');
    if (!scroller) return;

    const update = () => {
      const max = scroller.scrollHeight - scroller.clientHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, scroller.scrollTop / max)) : 0;
      bar.style.setProperty('--progress', ratio.toFixed(4));
      // 进度条随内容一起滚动，用 top 抵消滚动量，始终贴在视口顶部
      bar.style.top = `${scroller.scrollTop}px`;
    };

    update();
    scroller.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(update);
      observer.observe(scroller);
      const content = bar.parentElement;
      if (content) observer.observe(content);
    }

    return () => {
      scroller.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      observer?.disconnect();
    };
  }, []);

  return <div className="scroll-progress" ref={ref} aria-hidden="true" />;
}
