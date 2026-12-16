import { useMemo } from 'react';
import type { RefObject } from 'react';
import type { AnimPreset, SceneRef, Season } from '../types';
import { SceneRenderer } from './SceneRenderer';
import { buildScene } from './scenes/templates/registry';

interface Props {
  svgRef: RefObject<SVGSVGElement | null>;
  season: Season;
  scene: SceneRef;
  anim: AnimPreset;
  /** 可选：按槽位下标对齐的场景内嵌照片（冬季故事模式用） */
  photos?: readonly (string | null | undefined)[] | undefined;
}

export function SeasonScene({ svgRef, season, scene, anim, photos }: Props) {
  const spec = useMemo(() => buildScene(scene), [scene]);

  return (
    <div className="scene-wrap" data-scene={scene.id}>
      <SceneRenderer svgRef={svgRef} season={season} spec={spec} anim={anim} photos={photos} />
    </div>
  );
}
