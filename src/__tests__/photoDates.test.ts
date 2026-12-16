import { describe, expect, it } from 'vitest';
import { groupPhotosByDay, pickPhotoPool, stepPhotoDay } from '../lib/photoDates';
import type { PhotoMeta } from '../types';

const items: PhotoMeta[] = [
  { src: 'photos/a.jpg', takenAt: '2026-12-24', source: 'exif' },
  { src: 'photos/b.jpg', takenAt: '2026-12-24', source: 'filename' },
  { src: 'photos/c.jpg', takenAt: '2026-12-25', source: 'exif' },
  { src: 'photos/d.jpg', takenAt: null, source: 'none' }
];
const all = items.map((item) => item.src);

describe('groupPhotosByDay', () => {
  it('按拍摄日期分组并忽略未识别日期', () => {
    const grouped = groupPhotosByDay(items);
    expect(grouped.get('2026-12-24')).toEqual(['photos/a.jpg', 'photos/b.jpg']);
    expect(grouped.get('2026-12-25')).toEqual(['photos/c.jpg']);
    expect(grouped.size).toBe(2);
    expect([...grouped.values()].flat()).not.toContain('photos/d.jpg');
  });

  it('空输入返回空分组', () => {
    expect(groupPhotosByDay([]).size).toBe(0);
  });
});

describe('pickPhotoPool', () => {
  const grouped = groupPhotosByDay(items);

  it('当天有实拍时只返回当天照片', () => {
    expect(pickPhotoPool('2026-12-24', all, grouped)).toEqual({
      pool: ['photos/a.jpg', 'photos/b.jpg'],
      hasReal: true
    });
  });

  it('当天无实拍时回退全部图池', () => {
    expect(pickPhotoPool('2026-12-26', all, grouped)).toEqual({
      pool: all,
      hasReal: false
    });
  });

  it('空图池保持为空', () => {
    expect(pickPhotoPool('2026-12-26', [], grouped)).toEqual({ pool: [], hasReal: false });
  });

  it('固定日期不允许回退时，没有当天照片就返回空池', () => {
    expect(pickPhotoPool('2026-12-26', all, grouped, false)).toEqual({
      pool: [],
      hasReal: false
    });
    expect(pickPhotoPool('2026-12-24', all, grouped, false)).toEqual({
      pool: ['photos/a.jpg', 'photos/b.jpg'],
      hasReal: true
    });
  });

  it('返回副本，不污染调用方数组', () => {
    const source = ['photos/x.jpg'];
    const result = pickPhotoPool('2026-01-01', source, grouped);
    result.pool.push('photos/y.jpg');
    expect(source).toEqual(['photos/x.jpg']);
  });
});

describe('stepPhotoDay', () => {
  const days = ['2026-03-15', '2026-07-15', '2026-10-15', '2026-12-20', '2027-01-05'];

  it('命中中间时取相邻日期', () => {
    expect(stepPhotoDay('2026-07-15', days, -1)).toBe('2026-03-15');
    expect(stepPhotoDay('2026-07-15', days, 1)).toBe('2026-10-15');
    expect(stepPhotoDay('2026-12-20', days, 1)).toBe('2027-01-05');
  });

  it('命中首尾时越界返回 null', () => {
    expect(stepPhotoDay('2026-03-15', days, -1)).toBeNull();
    expect(stepPhotoDay('2027-01-05', days, 1)).toBeNull();
  });

  it('未命中时取插入点两侧的相邻日期', () => {
    expect(stepPhotoDay('2026-08-01', days, -1)).toBe('2026-07-15');
    expect(stepPhotoDay('2026-08-01', days, 1)).toBe('2026-10-15');
  });

  it('早于或晚于全部日期时只返回一侧', () => {
    expect(stepPhotoDay('2026-01-01', days, -1)).toBeNull();
    expect(stepPhotoDay('2026-01-01', days, 1)).toBe('2026-03-15');
    expect(stepPhotoDay('2027-02-01', days, -1)).toBe('2027-01-05');
    expect(stepPhotoDay('2027-02-01', days, 1)).toBeNull();
  });

  it('空数组返回 null', () => {
    expect(stepPhotoDay('2026-07-15', [], -1)).toBeNull();
    expect(stepPhotoDay('2026-07-15', [], 1)).toBeNull();
  });

  it('只有一个日期时两个方向都返回 null', () => {
    expect(stepPhotoDay('2026-07-15', ['2026-07-15'], -1)).toBeNull();
    expect(stepPhotoDay('2026-07-15', ['2026-07-15'], 1)).toBeNull();
  });
});
