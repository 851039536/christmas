import { describe, expect, it } from 'vitest';
import { SCENE_BUILDERS, buildScene } from '../components/scenes/templates/registry';
import { mulberry32 } from '../lib/random';
import { WINTER_PHOTO_SLOTS, winterPhotoSlotCount } from '../lib/scenePhotoSlots';
import type { WinterPhotoSceneId } from '../lib/scenePhotoSlots';
import { collectPathStrings } from '../lib/sceneSpec';
import type { SceneId } from '../types';

const WINTER_IDS = Object.keys(WINTER_PHOTO_SLOTS) as WinterPhotoSceneId[];
const OTHER_IDS = (Object.keys(SCENE_BUILDERS) as SceneId[]).filter(
  (id) => !WINTER_IDS.includes(id as WinterPhotoSceneId)
);

describe('winter photo slots', () => {
  it('八个冬季模板各有一组静态槽位，数量为 1–3 个', () => {
    expect(new Set(WINTER_IDS)).toEqual(
      new Set([
        'winter-tree',
        'winter-snowman',
        'winter-cottage',
        'winter-wreath',
        'winter-sleigh',
        'winter-lantern',
        'winter-hearth',
        'winter-village'
      ])
    );
    WINTER_IDS.forEach((id) => {
      const slots = WINTER_PHOTO_SLOTS[id];
      expect(slots.length).toBeGreaterThanOrEqual(1);
      expect(slots.length).toBeLessThanOrEqual(3);
      expect(winterPhotoSlotCount(id)).toBe(slots.length);
      const keys = new Set(slots.map((slot) => `${slot.cx},${slot.cy}`));
      expect(keys.size).toBe(slots.length);
    });
  });

  it('非冬季模板没有照片槽位', () => {
    OTHER_IDS.forEach((id) => expect(winterPhotoSlotCount(id)).toBe(0));
    OTHER_IDS.forEach((id) => {
      const spec = buildScene({ id, seed: 7 });
      expect(spec.photos).toBeUndefined();
    });
  });

  it('冬季场景生成的槽位都在 viewBox 内，带框饰与回落图元', () => {
    const seeds = [1, 17, 20261225, 7919];
    WINTER_IDS.forEach((id) => {
      seeds.forEach((seed) => {
        const spec = buildScene({ id, seed });
        expect(spec.photos).toHaveLength(WINTER_PHOTO_SLOTS[id].length);
        spec.photos?.forEach((slot, index) => {
          expect(slot.cx - slot.width / 2).toBeGreaterThanOrEqual(0);
          expect(slot.cx + slot.width / 2).toBeLessThanOrEqual(300);
          expect(slot.cy - slot.height / 2).toBeGreaterThanOrEqual(0);
          expect(slot.cy + slot.height / 2).toBeLessThanOrEqual(470);
          expect(slot.width).toBe(WINTER_PHOTO_SLOTS[id][index].width);
          expect(Number.isFinite(slot.at)).toBe(true);
          expect(slot.fallback?.length ?? 0).toBeGreaterThan(0);
          expect(slot.frame?.length ?? 0).toBeGreaterThan(0);
        });
        const raw = JSON.stringify(spec);
        expect(raw).not.toMatch(/NaN|Infinity/);
        collectPathStrings(spec).forEach((path) => expect(path.length).toBeGreaterThan(0));
      });
    });
  });

  it('同一种子构建结果一致，照片槽位不随随机流漂移', () => {
    WINTER_IDS.forEach((id) => {
      const a = SCENE_BUILDERS[id](mulberry32(123));
      const b = SCENE_BUILDERS[id](mulberry32(123));
      expect(a).toEqual(b);
      expect(a.photos).toHaveLength(WINTER_PHOTO_SLOTS[id].length);
    });
  });

  it('小屋未点灯时回落窗口仍是素色，不会报错', () => {
    const seeds = Array.from({ length: 20 }, (_, index) => index + 1);
    const kinds = new Set<string>();
    seeds.forEach((seed) => {
      const spec = buildScene({ id: 'winter-cottage', seed });
      spec.photos?.forEach((slot) => {
        slot.fallback?.forEach((shape) => {
          if (shape.className) kinds.add(shape.className);
        });
      });
    });
    expect(kinds.has('photo-glow')).toBe(true);
    expect(kinds.has('soft-fill')).toBe(true);
  });
});
