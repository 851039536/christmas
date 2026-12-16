import { describe, expect, it } from 'vitest';
import { uniqueName } from '../../vite-plugin-photos';

describe('uniqueName', () => {
  it('保留原文件名，不加时间戳前缀', () => {
    expect(uniqueName('2024-12-24-xmas.png', [])).toBe('2024-12-24-xmas.png');
    expect(uniqueName('IMG_20241224.jpg', [])).toBe('IMG_20241224.jpg');
  });

  it('重名时依次追加 -1、-2 序号', () => {
    expect(uniqueName('a.png', ['a.png'])).toBe('a-1.png');
    expect(uniqueName('a.png', ['a.png', 'a-1.png'])).toBe('a-2.png');
  });

  it('序号加在扩展名之前，扩展名保持不变', () => {
    expect(uniqueName('2024-12-24-xmas.PNG', ['2024-12-24-xmas.PNG'])).toBe(
      '2024-12-24-xmas-1.PNG'
    );
  });

  it('同名不同扩展名互不影响', () => {
    expect(uniqueName('a.png', ['a.jpg'])).toBe('a.png');
  });
});
