import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  changePhotoDay,
  dateFromFileName,
  deletePhotos,
  isImageBuffer,
  normalizeExifDate,
  pickTakenAt,
  sanitizePhotoName,
  syncManifest
} from '../../vite-plugin-photos';
import { photoDays, photosForDay, STATIC_PHOTOS } from '../lib/photos';

describe('sanitizePhotoName', () => {
  it('保留合法扩展名并转小写', () => {
    expect(sanitizePhotoName('holiday.JPG')).toBe('holiday.jpg');
    expect(sanitizePhotoName('a.webp')).toBe('a.webp');
  });

  it('去掉目录与危险字符', () => {
    expect(sanitizePhotoName('../../evil.png')).toBe('evil.png');
    expect(sanitizePhotoName('my photo (1).jpeg')).toBe('my-photo-1.jpeg');
  });

  it('拒绝非图片扩展名', () => {
    expect(sanitizePhotoName('shell.sh')).toBeNull();
    expect(sanitizePhotoName('noext')).toBeNull();
  });

  it('中文名回落到 photo，并限制长度', () => {
    expect(sanitizePhotoName('全家福.jpg')).toBe('photo.jpg');
    expect(sanitizePhotoName(`${'a'.repeat(100)}.png`)).toBe(`${'a'.repeat(48)}.png`);
  });
});

describe('isImageBuffer', () => {
  it('识别常见图片文件头', () => {
    expect(isImageBuffer(Buffer.from([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'a.jpg')).toBe(true);
    expect(
      isImageBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]), 'a.png')
    ).toBe(true);
    expect(isImageBuffer(Buffer.from('GIF89a......', 'ascii'), 'a.gif')).toBe(true);
    expect(isImageBuffer(Buffer.from('RIFF....WEBP', 'ascii'), 'a.webp')).toBe(true);
    expect(isImageBuffer(Buffer.from('....ftypavif....', 'ascii'), 'a.avif')).toBe(true);
  });

  it('拒绝伪装成图片的文本', () => {
    expect(isImageBuffer(Buffer.from('hello world!!!', 'ascii'), 'a.jpg')).toBe(false);
    expect(isImageBuffer(Buffer.from('hello world!!!', 'ascii'), 'a.png')).toBe(false);
  });
});

describe('photos', () => {
  it('STATIC_PHOTOS 是字符串数组', () => {
    expect(Array.isArray(STATIC_PHOTOS)).toBe(true);
    STATIC_PHOTOS.forEach((src) => expect(typeof src).toBe('string'));
  });

  it('有图日期列表升序且与分组一致', () => {
    const days = photoDays();
    expect([...days].sort()).toEqual(days);
    for (const key of days) {
      expect(photosForDay(key).length).toBeGreaterThan(0);
    }
  });

  it('没有实拍的日期返回空数组', () => {
    expect(photosForDay('1999-01-01')).toEqual([]);
  });
});

/** 构造最小 JPEG：SOI + APP1(Exif, DateTimeOriginal) + EOI，用于验证真实解析链路 */
function makeExifJpeg(date: string): Buffer {
  const tiff = Buffer.alloc(8 + 18 + 18 + 20);
  tiff.write('II', 0);
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);
  // IFD0：指向 Exif 子目录
  tiff.writeUInt16LE(1, 8);
  tiff.writeUInt16LE(0x8769, 10);
  tiff.writeUInt16LE(4, 12);
  tiff.writeUInt32LE(1, 14);
  tiff.writeUInt32LE(26, 18);
  tiff.writeUInt32LE(0, 22);
  // Exif IFD：DateTimeOriginal
  tiff.writeUInt16LE(1, 26);
  tiff.writeUInt16LE(0x9003, 28);
  tiff.writeUInt16LE(2, 30);
  tiff.writeUInt32LE(20, 32);
  tiff.writeUInt32LE(44, 36);
  tiff.writeUInt32LE(0, 40);
  tiff.write(`${date}\0`, 44, 'ascii');

  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'binary'), tiff]);
  const app1 = Buffer.alloc(4);
  app1[0] = 0xff;
  app1[1] = 0xe1;
  app1.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    app1,
    payload,
    Buffer.from([0xff, 0xd9])
  ]);
}

describe('normalizeExifDate', () => {
  it('接受 EXIF 字符串与 Date', () => {
    expect(normalizeExifDate('2024:12:24 18:30:11')).toBe('2024-12-24');
    expect(normalizeExifDate('2024-12-24T18:30:11')).toBe('2024-12-24');
    expect(normalizeExifDate(new Date(2026, 0, 5, 8, 0, 0))).toBe('2026-01-05');
  });

  it('拒绝非法与缺失值', () => {
    expect(normalizeExifDate('2024:02:30 10:00:00')).toBeNull();
    expect(normalizeExifDate('not-a-date')).toBeNull();
    expect(normalizeExifDate(undefined)).toBeNull();
    expect(normalizeExifDate(20240101)).toBeNull();
  });
});

describe('dateFromFileName', () => {
  it('识别上传时间戳与手工日期', () => {
    expect(dateFromFileName('20261224183000-holiday.jpg')).toBe('2026-12-24');
    expect(dateFromFileName('2024-12-24_全家福.jpeg')).toBe('2024-12-24');
    expect(dateFromFileName('IMG_20241231.png')).toBe('2024-12-31');
  });

  it('无日期或非法日期返回 null', () => {
    expect(dateFromFileName('holiday-1.jpg')).toBeNull();
    expect(dateFromFileName('2026-13-40.jpg')).toBeNull();
  });
});

describe('pickTakenAt', () => {
  it('优先级：EXIF > 文件名 > 修改时间 > 无', () => {
    expect(
      pickTakenAt({
        exif: { DateTimeOriginal: '2024:12:24 18:30:11' },
        name: '20260101-a.jpg',
        mtimeMs: new Date(2023, 3, 4).getTime()
      })
    ).toEqual({ takenAt: '2024-12-24', source: 'exif' });

    expect(
      pickTakenAt({ name: '20260101-a.jpg', mtimeMs: new Date(2023, 3, 4).getTime() })
    ).toEqual({ takenAt: '2026-01-01', source: 'filename' });

    expect(pickTakenAt({ name: 'a.jpg', mtimeMs: new Date(2023, 3, 4).getTime() })).toEqual({
      takenAt: '2023-04-04',
      source: 'mtime'
    });

    expect(pickTakenAt({ name: 'a.jpg' })).toEqual({ takenAt: null, source: 'none' });
  });

  it('EXIF 值非法时继续尝试后续来源', () => {
    expect(
      pickTakenAt({ exif: { DateTimeOriginal: '0000:00:00 00:00:00' }, name: '2026-12-25.jpg' })
    ).toEqual({ takenAt: '2026-12-25', source: 'filename' });
  });
});

describe('syncManifest', () => {
  it('从 JPEG 读取 EXIF 并写入 files + items', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'seasonal-exif-'));
    try {
      const dir = path.join(root, 'public', 'photos');
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path.join(dir, 'exif-241224.jpg'), makeExifJpeg('2024:12:24 18:30:11'));

      const files = await syncManifest(root);
      expect(files).toEqual(['photos/exif-241224.jpg']);

      const manifest = JSON.parse(
        await fs.readFile(path.join(root, 'src', 'generated', 'photos.json'), 'utf8')
      ) as { files: string[]; items: Array<Record<string, unknown>> };
      expect(manifest.files).toEqual(files);
      expect(manifest.items).toEqual([
        { src: 'photos/exif-241224.jpg', takenAt: '2024-12-24', source: 'exif' }
      ]);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('无 EXIF 时用修改时间兜底', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'seasonal-mtime-'));
    try {
      const dir = path.join(root, 'public', 'photos');
      await fs.mkdir(dir, { recursive: true });
      const file = path.join(dir, 'plain-shot.png');
      await fs.writeFile(
        file,
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
      );
      const stamp = new Date(2023, 4, 6, 12, 0, 0);
      await fs.utimes(file, stamp, stamp);

      const files = await syncManifest(root);
      expect(files).toEqual(['photos/plain-shot.png']);

      const manifest = JSON.parse(
        await fs.readFile(path.join(root, 'src', 'generated', 'photos.json'), 'utf8')
      ) as { items: Array<Record<string, unknown>> };
      expect(manifest.items[0]).toEqual({
        src: 'photos/plain-shot.png',
        takenAt: '2023-05-06',
        source: 'mtime'
      });
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});

async function readManifestItems(root: string): Promise<Array<Record<string, unknown>>> {
  const manifest = JSON.parse(
    await fs.readFile(path.join(root, 'src', 'generated', 'photos.json'), 'utf8')
  ) as { items: Array<Record<string, unknown>> };
  return manifest.items;
}

describe('手动设置照片日期', () => {
  it('手动日期覆盖自动识别，重扫后保留，清除后恢复自动', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'seasonal-day-'));
    try {
      const dir = path.join(root, 'public', 'photos');
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(
        path.join(dir, '20260101-demo.png'),
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
      );
      await syncManifest(root);

      expect(await changePhotoDay(root, '20260101-demo.png', '2024-12-24')).toEqual({
        ok: true,
        files: ['photos/20260101-demo.png']
      });
      expect(await readManifestItems(root)).toEqual([
        { src: 'photos/20260101-demo.png', takenAt: '2024-12-24', source: 'manual' }
      ]);

      await syncManifest(root);
      expect(await readManifestItems(root)).toEqual([
        { src: 'photos/20260101-demo.png', takenAt: '2024-12-24', source: 'manual' }
      ]);

      expect(await changePhotoDay(root, '20260101-demo.png', null)).toEqual({
        ok: true,
        files: ['photos/20260101-demo.png']
      });
      expect(await readManifestItems(root)).toEqual([
        { src: 'photos/20260101-demo.png', takenAt: '2026-01-01', source: 'filename' }
      ]);
      expect(await fs.stat(path.join(dir, '.photo-days.json')).catch(() => null)).toBeNull();
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('拒绝非法日期与不存在的照片', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'seasonal-day-err-'));
    try {
      const dir = path.join(root, 'public', 'photos');
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(
        path.join(dir, '20260101-demo.png'),
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
      );

      expect(await changePhotoDay(root, '20260101-demo.png', '2026-02-30')).toEqual({
        ok: false,
        status: 400,
        error: '日期格式应为 YYYY-MM-DD'
      });
      expect(await changePhotoDay(root, 'missing.png', '2024-12-24')).toEqual({
        ok: false,
        status: 404,
        error: '照片不存在'
      });
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('清单同步时清理已删除文件的手动日期', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'seasonal-day-prune-'));
    try {
      const dir = path.join(root, 'public', 'photos');
      await fs.mkdir(dir, { recursive: true });
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
      await fs.writeFile(path.join(dir, '20260101-a.png'), png);
      await fs.writeFile(path.join(dir, '20260102-b.png'), png);
      await changePhotoDay(root, '20260101-a.png', '2024-12-24');
      await changePhotoDay(root, '20260102-b.png', '2024-12-25');

      await fs.unlink(path.join(dir, '20260101-a.png'));
      await syncManifest(root);

      const overrides = JSON.parse(
        await fs.readFile(path.join(dir, '.photo-days.json'), 'utf8')
      ) as Record<string, string>;
      expect(overrides).toEqual({ 'photos/20260102-b.png': '2024-12-25' });
      expect(await readManifestItems(root)).toEqual([
        { src: 'photos/20260102-b.png', takenAt: '2024-12-25', source: 'manual' }
      ]);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});

describe('批量删除照片', () => {
  it('一次删除多张并清理对应手动日期', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'seasonal-delete-'));
    try {
      const dir = path.join(root, 'public', 'photos');
      await fs.mkdir(dir, { recursive: true });
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
      await fs.writeFile(path.join(dir, '20260101-a.png'), png);
      await fs.writeFile(path.join(dir, '20260102-b.png'), png);
      await fs.writeFile(path.join(dir, '20260103-c.png'), png);
      await changePhotoDay(root, '20260101-a.png', '2024-12-24');
      await changePhotoDay(root, '20260102-b.png', '2024-12-25');
      await syncManifest(root);

      const result = await deletePhotos(root, ['20260101-a.png', '20260102-b.png']);
      expect(result).toEqual({
        ok: true,
        deleted: ['photos/20260101-a.png', 'photos/20260102-b.png'],
        files: ['photos/20260103-c.png']
      });

      expect(await fs.stat(path.join(dir, '20260101-a.png')).catch(() => null)).toBeNull();
      expect(await fs.stat(path.join(dir, '20260102-b.png')).catch(() => null)).toBeNull();
      expect(await fs.stat(path.join(dir, '20260103-c.png')).catch(() => null)).not.toBeNull();
      expect(await fs.stat(path.join(dir, '.photo-days.json')).catch(() => null)).toBeNull();
      expect(await readManifestItems(root)).toEqual([
        { src: 'photos/20260103-c.png', takenAt: '2026-01-03', source: 'filename' }
      ]);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });

  it('忽略不存在的条目，全部不存在时返回 404', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'seasonal-delete-miss-'));
    try {
      const dir = path.join(root, 'public', 'photos');
      await fs.mkdir(dir, { recursive: true });
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
      await fs.writeFile(path.join(dir, '20260101-a.png'), png);
      await syncManifest(root);

      const partial = await deletePhotos(root, ['missing.png', '20260101-a.png', '../evil.png']);
      expect(partial).toEqual({
        ok: true,
        deleted: ['photos/20260101-a.png'],
        files: []
      });

      expect(await deletePhotos(root, ['missing.png', '../evil.png'])).toEqual({
        ok: false,
        status: 404,
        error: '照片不存在'
      });
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  });
});
