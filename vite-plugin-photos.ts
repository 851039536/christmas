import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import exifr from 'exifr';
import { CONFIG } from './src/config.ts';
import { dayKeyOf, parseDayKey } from './src/lib/calendar.ts';
import type { PhotoMeta, PhotoSource } from './src/types.ts';

const PHOTO_DIR = 'public/photos';
const MANIFEST_FILE = 'src/generated/photos.json';
const OVERRIDES_FILE = path.join(PHOTO_DIR, '.photo-days.json');
const EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif']);
/** 与上传页共用同一个上限，避免两处各写一份 */
const MAX_FILE_BYTES = CONFIG.photoMaxMB * 1024 * 1024;
const MAX_BODY_BYTES = 25 * 1024 * 1024;

/** EXIF 时间标签，按优先级排列；EXIF 是无时区的本地墙钟时间，只取日期部分 */
const EXIF_DATE_KEYS = ['DateTimeOriginal', 'CreateDate', 'ModifyDate'];
const EXIF_OPTIONS = {
  pick: EXIF_DATE_KEYS,
  reviveValues: false,
  translateKeys: true,
  translateValues: false,
  xmp: false,
  icc: false,
  iptc: false,
  jfif: false,
  ihdr: false,
  makerNote: false,
  userComment: false
};

/** EXIF 原始值（"2024:12:24 18:30:11" 或 Date）→ YYYY-MM-DD，非法返回 null */
export function normalizeExifDate(raw: unknown): string | null {
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    return dayKeyOf(raw);
  }
  if (typeof raw !== 'string') return null;
  const match = /^(\d{4})[:-](\d{2})[:-](\d{2})/.exec(raw.trim());
  if (!match) return null;
  const key = `${match[1]}-${match[2]}-${match[3]}`;
  return parseDayKey(key) ? key : null;
}

/** 文件名里的日期：兼容上传命名 YYYYMMDDHHmmss- 与手工命名 2024-12-24 / 20241224 */
export function dateFromFileName(name: string): string | null {
  const base = path.basename(name, path.extname(name));
  const match = /((?:19|20)\d{2})[-_]?(\d{2})[-_]?(\d{2})/.exec(base);
  if (!match) return null;
  const key = `${match[1]}-${match[2]}-${match[3]}`;
  return parseDayKey(key) ? key : null;
}

function dayKeyFromMs(ms: number): string | null {
  if (!Number.isFinite(ms) || ms <= 0) return null;
  return dayKeyOf(new Date(ms));
}

/** 拍摄日期归属：EXIF → 文件名 → 文件修改时间 → 无 */
export function pickTakenAt(input: {
  exif?: Record<string, unknown> | null | undefined;
  name: string;
  mtimeMs?: number | undefined;
}): { takenAt: string | null; source: PhotoSource } {
  for (const key of EXIF_DATE_KEYS) {
    const value = normalizeExifDate(input.exif?.[key]);
    if (value) return { takenAt: value, source: 'exif' };
  }
  const fromName = dateFromFileName(input.name);
  if (fromName) return { takenAt: fromName, source: 'filename' };
  const fromMtime = input.mtimeMs ? dayKeyFromMs(input.mtimeMs) : null;
  if (fromMtime) return { takenAt: fromMtime, source: 'mtime' };
  return { takenAt: null, source: 'none' };
}

/** 去掉目录、限制字符集与长度，保留允许的图片扩展名 */
export function sanitizePhotoName(name: string): string | null {
  const fileName = path.basename(name);
  const rawExt = path.extname(fileName);
  const ext = rawExt.toLowerCase();
  if (!EXTENSIONS.has(ext)) return null;
  const base = fileName
    .slice(0, fileName.length - rawExt.length)
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 48);
  return `${base || 'photo'}${ext}`;
}

/** 用文件头校验真实图片类型，避免只改扩展名的伪装文件 */
export function isImageBuffer(buffer: Buffer, name: string): boolean {
  const ext = path.extname(name).toLowerCase();
  if (buffer.length < 12) return false;
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case '.png':
      return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    case '.gif': {
      const head = buffer.subarray(0, 6).toString('ascii');
      return head === 'GIF87a' || head === 'GIF89a';
    }
    case '.webp':
      return (
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case '.avif': {
      if (buffer.subarray(4, 8).toString('ascii') !== 'ftyp') return false;
      const brands = buffer.subarray(8, Math.min(buffer.length, 40)).toString('ascii');
      return brands.includes('avif') || brands.includes('avis');
    }
    default:
      return false;
  }
}

export async function listPhotos(root: string): Promise<string[]> {
  const dir = path.join(root, PHOTO_DIR);
  await fs.mkdir(dir, { recursive: true });
  const entries = await fs.readdir(dir, { withFileTypes: true });
  return entries
    .filter(
      (entry) =>
        entry.isFile() &&
        !entry.name.startsWith('.') &&
        EXTENSIONS.has(path.extname(entry.name).toLowerCase())
    )
    .map((entry) => `photos/${entry.name}`)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

interface CachedMeta {
  mtimeMs: number;
  size: number;
  meta: PhotoMeta;
}

const metaCache = new Map<string, CachedMeta>();

async function parseExif(input: string | Buffer): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await exifr.parse(input, EXIF_OPTIONS);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function rememberMeta(
  file: string,
  size: number,
  mtimeMs: number | undefined,
  exif: Record<string, unknown> | null
): PhotoMeta {
  const src = `photos/${file}`;
  const { takenAt, source } = pickTakenAt({ exif, name: file, mtimeMs });
  const meta: PhotoMeta = { src, takenAt, source };
  if (mtimeMs !== undefined) metaCache.set(src, { mtimeMs, size, meta });
  return meta;
}

async function readPhotoMeta(root: string, file: string): Promise<PhotoMeta> {
  const src = `photos/${file}`;
  const abs = path.join(root, PHOTO_DIR, file);
  const stat = await fs.stat(abs).catch(() => null);
  const cached = metaCache.get(src);
  if (cached && stat && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached.meta;
  }
  const exif = await parseExif(abs);
  return rememberMeta(file, stat?.size ?? 0, stat?.mtimeMs, exif);
}

async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const output = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      output[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return output;
}

export type PhotoDayOverrides = Record<string, string>;

/** 读取手动设置的归属日期（src → YYYY-MM-DD）；文件缺失或损坏时视为没有覆盖 */
export async function readPhotoOverrides(root: string): Promise<PhotoDayOverrides> {
  const raw = await fs.readFile(path.join(root, OVERRIDES_FILE), 'utf8').catch(() => '');
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const overrides: PhotoDayOverrides = {};
  for (const [src, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!src.startsWith('photos/') || typeof value !== 'string') continue;
    const day = value.trim();
    if (parseDayKey(day)) overrides[src] = day;
  }
  return overrides;
}

export async function writePhotoOverrides(
  root: string,
  overrides: Readonly<PhotoDayOverrides>
): Promise<void> {
  const target = path.join(root, OVERRIDES_FILE);
  const entries = Object.entries(overrides).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  if (entries.length === 0) {
    await fs.rm(target, { force: true });
    return;
  }
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, `${JSON.stringify(Object.fromEntries(entries), null, 2)}\n`, 'utf8');
}

function parseOverrideDay(value: unknown): { ok: true; day: string | null } | { ok: false } {
  if (value === undefined || value === null || value === '') return { ok: true, day: null };
  if (typeof value !== 'string') return { ok: false };
  const day = value.trim();
  return parseDayKey(day) ? { ok: true, day } : { ok: false };
}

export async function syncManifest(root: string): Promise<string[]> {
  const files = await listPhotos(root);
  const overrides = await readPhotoOverrides(root);
  const alive = new Set(files);
  const stale = Object.keys(overrides).filter((src) => !alive.has(src));
  for (const src of stale) delete overrides[src];
  if (stale.length) await writePhotoOverrides(root, overrides);

  const items = await mapLimit(files, 4, async (src) => {
    const meta = await readPhotoMeta(root, src.slice('photos/'.length));
    const manual = overrides[src];
    return manual ? { ...meta, takenAt: manual, source: 'manual' as const } : meta;
  });

  for (const key of metaCache.keys()) {
    if (!alive.has(key)) metaCache.delete(key);
  }

  const target = path.join(root, MANIFEST_FILE);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, `${JSON.stringify({ files, items }, null, 2)}\n`, 'utf8');
  return files;
}

/**
 * 落盘文件名：保留用户原文件名，让日期解析（EXIF → 文件名 → mtime）能读到用户写的日期。
 * 重名时只追加 -1、-2 序号，不再加时间戳前缀覆盖日期。
 */
export function uniqueName(safeName: string, existing: readonly string[]): string {
  const ext = path.extname(safeName);
  const base = path.basename(safeName, ext);
  let candidate = `${base}${ext}`;
  let index = 1;
  while (existing.includes(candidate)) {
    candidate = `${base}-${index}${ext}`;
    index += 1;
  }
  return candidate;
}

export type PhotoDayUpdateResult =
  | { ok: true; files: string[] }
  | { ok: false; status: number; error: string };

/** 手动把照片归到某一天；takenAt 为 null / 空串时清除手动日期，恢复自动识别 */
export async function changePhotoDay(
  root: string,
  name: string,
  takenAt: unknown
): Promise<PhotoDayUpdateResult> {
  const base = typeof name === 'string' ? path.basename(name) : '';
  const target = `photos/${base}`;
  const files = await listPhotos(root);
  if (!base || !files.includes(target)) {
    return { ok: false, status: 404, error: '照片不存在' };
  }

  const parsed = parseOverrideDay(takenAt);
  if (!parsed.ok) return { ok: false, status: 400, error: '日期格式应为 YYYY-MM-DD' };

  const overrides = await readPhotoOverrides(root);
  if (parsed.day) overrides[target] = parsed.day;
  else delete overrides[target];
  await writePhotoOverrides(root, overrides);

  const next = await syncManifest(root);
  return { ok: true, files: next };
}

export type PhotoDeleteResult =
  | { ok: true; deleted: string[]; files: string[] }
  | { ok: false; status: number; error: string };

/** 删除一张或多张照片（忽略不存在的条目）；同步清单时自动清理对应的手动日期 */
export async function deletePhotos(
  root: string,
  names: readonly unknown[]
): Promise<PhotoDeleteResult> {
  const dir = path.join(root, PHOTO_DIR);
  const existing = new Set(await listPhotos(root));
  const deleted: string[] = [];
  for (const raw of names) {
    const base = typeof raw === 'string' ? path.basename(raw) : '';
    const target = `photos/${base}`;
    if (!base || !existing.has(target)) continue;
    await fs.unlink(path.join(dir, base));
    existing.delete(target);
    deleted.push(target);
  }
  if (!deleted.length) return { ok: false, status: 404, error: '照片不存在' };
  const files = await syncManifest(root);
  return { ok: true, deleted, files };
}

function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer | string) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buffer.length;
      if (total > limit) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(buffer);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function send(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function handle(req: IncomingMessage, res: ServerResponse, root: string): Promise<void> {
  const dir = path.join(root, PHOTO_DIR);
  const url = new URL(req.url ?? '/', 'http://localhost');

  if (req.method === 'POST') {
    const raw = await readBody(req, MAX_BODY_BYTES);
    let body: { name?: unknown; data?: unknown; takenAt?: unknown };
    try {
      body = JSON.parse(raw.toString('utf8')) as { name?: unknown; data?: unknown; takenAt?: unknown };
    } catch {
      send(res, 400, { error: 'JSON 解析失败' });
      return;
    }

    const dayInput = parseOverrideDay(body.takenAt);
    if (!dayInput.ok) {
      send(res, 400, { error: '日期格式应为 YYYY-MM-DD' });
      return;
    }

    const original = typeof body.name === 'string' ? body.name : 'photo.png';
    const safe = sanitizePhotoName(original);
    if (!safe) {
      send(res, 415, { error: '仅支持 jpg / png / webp / avif / gif' });
      return;
    }

    const data = typeof body.data === 'string' ? body.data : '';
    const base64 = data.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(base64, 'base64');
    if (!buffer.length) {
      send(res, 400, { error: '文件为空' });
      return;
    }
    if (buffer.length > MAX_FILE_BYTES) {
      send(res, 413, { error: '单张图片超过 15MB' });
      return;
    }
    if (!isImageBuffer(buffer, safe)) {
      send(res, 415, { error: '文件内容不是有效图片' });
      return;
    }

    const existing = (await listPhotos(root)).map((src) => src.slice('photos/'.length));
    const fileName = uniqueName(safe, existing);
    await fs.writeFile(path.join(dir, fileName), buffer);
    const stat = await fs.stat(path.join(dir, fileName)).catch(() => null);
    rememberMeta(fileName, buffer.length, stat?.mtimeMs, await parseExif(buffer));
    if (dayInput.day) {
      const overrides = await readPhotoOverrides(root);
      overrides[`photos/${fileName}`] = dayInput.day;
      await writePhotoOverrides(root, overrides);
    }
    const files = await syncManifest(root);
    send(res, 200, { name: fileName, files });
    return;
  }

  if (req.method === 'PATCH') {
    const raw = await readBody(req, 4096);
    let payload: unknown;
    try {
      payload = JSON.parse(raw.toString('utf8'));
    } catch {
      send(res, 400, { error: 'JSON 解析失败' });
      return;
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      send(res, 400, { error: '请求内容格式错误' });
      return;
    }
    const body = payload as { name?: unknown; takenAt?: unknown };
    if (!('takenAt' in body)) {
      send(res, 400, { error: '缺少 takenAt' });
      return;
    }
    const result = await changePhotoDay(
      root,
      typeof body.name === 'string' ? body.name : '',
      body.takenAt
    );
    if (!result.ok) {
      send(res, result.status, { error: result.error });
      return;
    }
    send(res, 200, {
      name: typeof body.name === 'string' ? path.basename(body.name) : '',
      files: result.files
    });
    return;
  }

  if (req.method === 'DELETE') {
    const raw = url.searchParams.get('name');
    if (raw !== null) {
      const result = await deletePhotos(root, [raw]);
      if (!result.ok) {
        send(res, result.status, { error: result.error });
        return;
      }
      send(res, 200, { files: result.files });
      return;
    }

    let payload: unknown;
    try {
      payload = JSON.parse((await readBody(req, 64 * 1024)).toString('utf8'));
    } catch {
      send(res, 400, { error: 'JSON 解析失败' });
      return;
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      send(res, 400, { error: '请求内容格式错误' });
      return;
    }
    const names = (payload as { names?: unknown }).names;
    if (!Array.isArray(names) || names.length === 0 || names.some((item) => typeof item !== 'string')) {
      send(res, 400, { error: '缺少要删除的照片' });
      return;
    }
    const result = await deletePhotos(root, names);
    if (!result.ok) {
      send(res, result.status, { error: result.error });
      return;
    }
    send(res, 200, { deleted: result.deleted, files: result.files });
    return;
  }

  send(res, 405, { error: '不支持的请求方法' });
}

/** 扫描 public/photos 生成 src/generated/photos.json，并在开发服务器提供上传 / 改日期 / 删除接口 */
export default function photosPlugin(): Plugin {
  let root = process.cwd();

  return {
    name: 'seasonal-photos',
    configResolved(config) {
      root = config.root;
    },
    async buildStart() {
      await syncManifest(root);
    },
    configureServer(server) {
      const dir = path.resolve(root, PHOTO_DIR);
      server.watcher.add(dir);

      const onFileChange = (file: string) => {
        const relative = path.relative(dir, path.resolve(file));
        if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return;
        if (!EXTENSIONS.has(path.extname(relative).toLowerCase())) return;
        syncManifest(root).catch((error: unknown) => {
          server.config.logger.error(`[photos] 同步清单失败：${String(error)}`);
        });
      };

      server.watcher.on('add', onFileChange);
      server.watcher.on('unlink', onFileChange);

      server.middlewares.use('/api/photos', (req, res) => {
        handle(req, res, root).catch((error: unknown) => {
          send(res, 500, { error: String(error) });
        });
      });

      syncManifest(root).catch((error: unknown) => {
        server.config.logger.error(`[photos] 初始化清单失败：${String(error)}`);
      });
    }
  };
}
