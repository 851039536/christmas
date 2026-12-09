import { useCallback, useEffect, useRef } from 'react';
import { CONFIG } from './config';
import { ActLabel } from './components/ActLabel';
import { ActNav } from './components/ActNav';
import { BackgroundCanvas } from './components/BackgroundCanvas';
import { Footer } from './components/Footer';
import { Masthead } from './components/Masthead';
import { PhotoFrames } from './components/PhotoFrames';
import { ReplayButton } from './components/ReplayButton';
import { TreeScene } from './components/TreeScene';
import { Veil } from './components/Veil';
import { Wish } from './components/Wish';
import { useBackgroundCanvas } from './hooks/useBackgroundCanvas';
import { useFrameLayout } from './hooks/useFrameLayout';
import { usePhotoPicker } from './hooks/usePhotoPicker';
import { useReducedMotion } from './hooks/useReducedMotion';
import { useSceneMachine } from './hooks/useSceneMachine';

export default function App() {
  const reduce = useReducedMotion();
  const photos = usePhotoPicker();

  const treeRef = useRef<SVGSVGElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const footRef = useRef<HTMLElement>(null);

  const { canvasRef, resize, measure, reset, setAct } = useBackgroundCanvas({ reduce, treeRef });
  const { placements, relayout } = useFrameLayout({
    count: photos.sources.length,
    treeRef,
    headRef,
    footRef
  });

  const onActChange = useCallback((index: number) => setAct(index), [setAct]);
  const onReplay = useCallback(() => {
    reset();
    relayout();
  }, [reset, relayout]);

  const scenes = useSceneMachine({ reduce, onActChange, onReplay });

  // 字体加载完成后重新量树体与相框，避免字宽变化导致错位
  useEffect(() => {
    const fonts = document.fonts;
    if (!fonts || !fonts.ready) return;
    let cancelled = false;
    fonts.ready.then(() => {
      if (cancelled) return;
      measure();
      relayout();
    });
    return () => {
      cancelled = true;
    };
  }, [measure, relayout]);

  // resize：防抖后重算画布尺寸与相框布局
  useEffect(() => {
    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        resize();
        relayout();
      }, 160);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, [resize, relayout]);

  return (
    <>
      <BackgroundCanvas canvasRef={canvasRef} />
      <Veil on={scenes.veilOn} />
      <Masthead headRef={headRef} />
      <main className="stage">
        <TreeScene svgRef={treeRef} />
      </main>
      <Footer footRef={footRef} />
      <Wish />
      <PhotoFrames
        sources={photos.sources}
        placements={placements}
        onPick={photos.open}
        onStatus={photos.reportStatus}
      />
      <ActLabel act={scenes.act} />
      <ActNav acts={CONFIG.acts} index={scenes.index} onGo={scenes.go} />
      <ReplayButton onReplay={scenes.replay} />
    </>
  );
}
