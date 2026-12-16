import { describe, expect, it } from 'vitest';
import { SEASONS } from '../config';
import { SCENE_BUILDERS } from '../components/scenes/templates/registry';
import { dayInfo } from '../lib/calendar';
import { holidayOf } from '../lib/holidays';
import { mulberry32 } from '../lib/random';
import { collectPathStrings } from '../lib/sceneSpec';
import { sceneForDay, seasonOrdinal } from '../lib/sceneSchedule';
import type { SceneId, Season } from '../types';

const SEASONS_LIST: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const SCENE_IDS = Object.keys(SCENE_BUILDERS) as SceneId[];

function eachDay(from: Date, to: Date, visit: (day: ReturnType<typeof dayInfo>) => void) {
  const cursor = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  while (cursor <= to) {
    visit(dayInfo(new Date(cursor)));
    cursor.setDate(cursor.getDate() + 1);
  }
}

describe('sceneSchedule', () => {
  it('每季配置 6 个模板且与注册表一一对应', () => {
    expect(SCENE_IDS).toHaveLength(24);
    SEASONS_LIST.forEach((season) => {
      const ids = SEASONS[season].sceneIds;
      expect(ids).toHaveLength(6);
      ids.forEach((id) => expect(SCENE_IDS).toContain(id));
    });
  });

  it('同一天结果确定，且始终使用本季模板', () => {
    eachDay(new Date(2026, 0, 1), new Date(2028, 11, 31), (day) => {
      const scene = sceneForDay(day);
      expect(sceneForDay(day)).toEqual(scene);
      expect(SEASONS[day.season].sceneIds).toContain(scene.id);
      expect(Number.isFinite(scene.seed)).toBe(true);
    });
  });

  it('相邻两天模板不同（节日固定主景除外）', () => {
    let previous: { key: string; id: SceneId; pinned: boolean } | null = null;
    eachDay(new Date(2026, 0, 1), new Date(2028, 11, 31), (day) => {
      const scene = sceneForDay(day);
      const pinned = Boolean(holidayOf(day)?.sceneId);
      if (previous && previous.key !== day.key && !previous.pinned && !pinned) {
        expect(scene.id).not.toBe(previous.id);
      }
      previous = { key: day.key, id: scene.id, pinned };
    });
  });

  it('每个 6 天小组内 6 个模板各出现一次', () => {
    const starts: Array<[number, number]> = [
      [2027, 2],
      [2027, 5],
      [2027, 8],
      [2027, 11]
    ];
    starts.forEach(([year, month]) => {
      const ids = Array.from({ length: 6 }, (_, offset) =>
        sceneForDay(dayInfo(new Date(year, month, 1 + offset))).id
      );
      expect(new Set(ids).size).toBe(6);
    });
  });

  it('季节序号从季节起始日算起，冬季跨年', () => {
    expect(seasonOrdinal(dayInfo(new Date(2027, 2, 1)))).toBe(0);
    expect(seasonOrdinal(dayInfo(new Date(2027, 2, 6)))).toBe(5);
    expect(seasonOrdinal(dayInfo(new Date(2027, 0, 1)))).toBe(31);
    expect(seasonOrdinal(dayInfo(new Date(2026, 11, 1)))).toBe(0);
  });

  it('平安夜、圣诞固定圣诞树，万圣夜固定南瓜丰收', () => {
    expect(sceneForDay(dayInfo(new Date(2026, 11, 24))).id).toBe('winter-tree');
    expect(sceneForDay(dayInfo(new Date(2026, 11, 25))).id).toBe('winter-tree');
    expect(sceneForDay(dayInfo(new Date(2026, 9, 31))).id).toBe('autumn-harvest');
  });
});

describe('scene builders', () => {
  const seeds = Array.from({ length: 12 }, (_, index) => index * 7919 + 17);

  it('每个模板都能生成结构完整、数值有限的主景', () => {
    SCENE_IDS.forEach((id) => {
      seeds.forEach((seed) => {
        const spec = SCENE_BUILDERS[id](mulberry32(seed));
        expect(spec.label.length).toBeGreaterThan(0);
        expect(spec.lines.length).toBeGreaterThan(0);
        expect(spec.lines.length).toBeLessThanOrEqual(20);
        expect(spec.decor?.length ?? 0).toBeLessThanOrEqual(50);
        const raw = JSON.stringify(spec);
        expect(raw).not.toMatch(/NaN|Infinity|undefined|null/);
        collectPathStrings(spec).forEach((path) => {
          expect(path.length).toBeGreaterThan(0);
        });
      });
    });
  });

  it('同一种子结果一致，不同种子会产生构图差异', () => {
    SCENE_IDS.forEach((id) => {
      const first = SCENE_BUILDERS[id](mulberry32(12345));
      const second = SCENE_BUILDERS[id](mulberry32(12345));
      expect(first).toEqual(second);
      const signatures = new Set(
        seeds.map((seed) => JSON.stringify(SCENE_BUILDERS[id](mulberry32(seed))))
      );
      expect(signatures.size).toBeGreaterThan(1);
    });
  });

  it('每季六个模板的无障碍描述互不相同', () => {
    SEASONS_LIST.forEach((season) => {
      const labels = SEASONS[season].sceneIds.map((id) => SCENE_BUILDERS[id](mulberry32(1)).label);
      expect(new Set(labels).size).toBe(6);
    });
  });
});
