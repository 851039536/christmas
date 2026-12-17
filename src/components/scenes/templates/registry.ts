import { mulberry32 } from '../../../lib/random';
import type { SceneBuilder, SceneSpec } from '../../../lib/sceneSpec';
import type { SceneId, SceneRef } from '../../../types';
import {
  autumnBicycle,
  autumnGinkgo,
  autumnHarvest,
  autumnMaple,
  autumnMoon,
  autumnPersimmon,
  autumnReeds,
  autumnSwing
} from './autumn';
import {
  springBoat,
  springBouquet,
  springBranch,
  springKite,
  springMushroom,
  springTree,
  springWillow,
  springWindmill
} from './spring';
import {
  summerBeach,
  summerCamp,
  summerChime,
  summerMelon,
  summerPond,
  summerRainbow,
  summerSail,
  summerSunflower
} from './summer';
import {
  winterCottage,
  winterHearth,
  winterLantern,
  winterSleigh,
  winterSnowman,
  winterTree,
  winterVillage,
  winterWreath
} from './winter';

export const SCENE_BUILDERS: Record<SceneId, SceneBuilder> = {
  'winter-tree': winterTree,
  'winter-snowman': winterSnowman,
  'winter-cottage': winterCottage,
  'winter-wreath': winterWreath,
  'winter-sleigh': winterSleigh,
  'winter-lantern': winterLantern,
  'winter-hearth': winterHearth,
  'winter-village': winterVillage,
  'spring-branch': springBranch,
  'spring-bouquet': springBouquet,
  'spring-tree': springTree,
  'spring-kite': springKite,
  'spring-willow': springWillow,
  'spring-mushroom': springMushroom,
  'spring-windmill': springWindmill,
  'spring-boat': springBoat,
  'summer-sail': summerSail,
  'summer-sunflower': summerSunflower,
  'summer-pond': summerPond,
  'summer-chime': summerChime,
  'summer-beach': summerBeach,
  'summer-camp': summerCamp,
  'summer-melon': summerMelon,
  'summer-rainbow': summerRainbow,
  'autumn-maple': autumnMaple,
  'autumn-ginkgo': autumnGinkgo,
  'autumn-harvest': autumnHarvest,
  'autumn-persimmon': autumnPersimmon,
  'autumn-reeds': autumnReeds,
  'autumn-swing': autumnSwing,
  'autumn-moon': autumnMoon,
  'autumn-bicycle': autumnBicycle
};

/** 同一天 + 同一模板 → 同一份主景数据 */
export function buildScene(scene: SceneRef): SceneSpec {
  return SCENE_BUILDERS[scene.id](mulberry32(scene.seed));
}
