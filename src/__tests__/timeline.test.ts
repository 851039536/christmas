import { describe, expect, it } from 'vitest';
import {
  buildTimeline,
  countTimelineBySeason,
  filterTimeline,
  timelinePhotos
} from '../lib/timeline';
import type { PhotoMeta } from '../types';

const META = new Map<string, PhotoMeta>([
  ['photos/a.jpg', { src: 'photos/a.jpg', takenAt: '2026-12-25', source: 'filename' }],
  ['photos/b.jpg', { src: 'photos/b.jpg', takenAt: '2026-12-25', source: 'filename' }],
  ['photos/c.jpg', { src: 'photos/c.jpg', takenAt: '2026-03-15', source: 'exif' }],
  ['photos/d.jpg', { src: 'photos/d.jpg', takenAt: '2026-12-01', source: 'exif' }],
  ['photos/e.jpg', { src: 'photos/e.jpg', takenAt: '2026-07-04', source: 'filename' }],
  ['photos/f.jpg', { src: 'photos/f.jpg', takenAt: '2025-10-02', source: 'mtime' }],
  ['photos/g.jpg', { src: 'photos/g.jpg', takenAt: 'not-a-date', source: 'none' }],
  ['photos/u.jpg', { src: 'photos/u.jpg', takenAt: null, source: 'none' }]
]);
const PHOTOS = [...META.keys()];

describe('buildTimeline', () => {
  it('按年月倒序分组、组内按日号倒序，未定日期放在末尾', () => {
    const groups = buildTimeline(PHOTOS, META);
    expect(groups.map((group) => group.key)).toEqual([
      '2026-12',
      '2026-07',
      '2026-03',
      '2025-10',
      'undated'
    ]);
    const december = groups[0];
    expect(december.title).toBe('2026 年 12 月');
    expect(december.season).toBe('winter');
    expect(december.entries.map((entry) => entry.src)).toEqual([
      'photos/a.jpg',
      'photos/b.jpg',
      'photos/d.jpg'
    ]);
    expect(december.entries[0].holiday).toBe('圣诞');
    expect(december.entries[0].weekday).toBe('星期五');
    expect(december.entries[1].holiday).toBe('圣诞');
    expect(december.entries[2].day).toBe(1);
    expect(groups[1].season).toBe('summer');
    expect(groups[2].season).toBe('spring');
    expect(groups[3].season).toBe('autumn');
    const undated = groups[4];
    expect(undated.title).toBe('未定日期');
    expect(undated.season).toBeNull();
    expect(undated.entries.map((entry) => entry.src)).toEqual(['photos/g.jpg', 'photos/u.jpg']);
  });

  it('空图池返回空分组，不产生未定日期组', () => {
    expect(buildTimeline([], META)).toEqual([]);
  });

  it('同输入结果稳定', () => {
    expect(buildTimeline(PHOTOS, META)).toEqual(buildTimeline(PHOTOS, META));
  });
});

describe('filterTimeline / countTimelineBySeason', () => {
  const groups = buildTimeline(PHOTOS, META);

  it('按季节筛选并去掉空月份；全部包含未定日期组', () => {
    expect(filterTimeline(groups, 'winter').map((group) => group.key)).toEqual(['2026-12']);
    expect(filterTimeline(groups, 'summer').map((group) => group.key)).toEqual(['2026-07']);
    expect(filterTimeline(groups, 'spring').map((group) => group.key)).toEqual(['2026-03']);
    expect(filterTimeline(groups, 'autumn').map((group) => group.key)).toEqual(['2025-10']);
    expect(filterTimeline(groups, 'all')).toEqual(groups);
    expect(timelinePhotos(filterTimeline(groups, 'winter'))).toHaveLength(3);
  });

  it('季节没有照片时返回空列表', () => {
    const onlyWinter = filterTimeline(groups, 'winter');
    const summer = filterTimeline(onlyWinter, 'summer');
    expect(summer).toEqual([]);
  });

  it('统计各季节与全部数量（未定日期计入全部）', () => {
    expect(countTimelineBySeason(groups)).toEqual({
      all: 8,
      spring: 1,
      summer: 1,
      autumn: 1,
      winter: 3
    });
    expect(timelinePhotos(groups)).toHaveLength(8);
  });
});
