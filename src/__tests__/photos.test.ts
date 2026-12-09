import { describe, expect, it } from 'vitest';
import { CONFIG } from '../config';
import { pad, photoEntries } from '../lib/photos';
import type { PhotoConfig } from '../types';

const base: PhotoConfig = { ...CONFIG };

describe('photoEntries', () => {
  it('按约定生成 12 张两位数命名的图片', () => {
    const list = photoEntries({ ...base, photos: null });
    expect(list).toHaveLength(12);
    expect(list[0]).toBe('photos/01.jpg');
    expect(list[11]).toBe('photos/12.jpg');
  });

  it('photos 数组优先于约定命名', () => {
    const list = photoEntries({ ...base, photos: ['photos/a.png', 'photos/b.jpg'] });
    expect(list).toEqual(['photos/a.png', 'photos/b.jpg']);
  });

  it('自定义路径与扩展名', () => {
    const list = photoEntries({ ...base, photos: null, photoPath: 'img/', photoExt: 'webp', photoCount: 2 });
    expect(list).toEqual(['img/01.webp', 'img/02.webp']);
  });

  it('数量非法时至少生成 1 张', () => {
    expect(photoEntries({ ...base, photos: null, photoCount: 0 })).toHaveLength(1);
    expect(photoEntries({ ...base, photos: null, photoCount: -3 })).toHaveLength(1);
  });
});

describe('pad', () => {
  it('补齐两位', () => {
    expect(pad(1)).toBe('01');
    expect(pad(9)).toBe('09');
    expect(pad(10)).toBe('10');
    expect(pad(120)).toBe('120');
  });
});
