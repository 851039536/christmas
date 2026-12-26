/**
 * fnpack 在 Windows 上不保留 Unix 可执行位，普通文件也会写成 0666。
 * 这个只依赖 Node 标准库的后处理器重写 FPK（tar）及其内嵌 app.tgz 的
 * POSIX 权限位，不改路径与内容。
 *
 * 用法：node scripts/normalize-fpk.mjs [four-seasons-card.fpk]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const BLOCK = 512;

function fieldText(block, offset, length) {
  const slice = block.subarray(offset, offset + length);
  const nul = slice.indexOf(0);
  return slice.subarray(0, nul < 0 ? length : nul).toString('utf8');
}

function octal(block, offset, length, label) {
  const text = fieldText(block, offset, length).trim();
  if (text === '') return 0;
  if (!/^[0-7]+$/.test(text)) throw new Error(`Invalid ${label} field in tar header: ${text}`);
  return Number.parseInt(text, 8);
}

function writeField(block, offset, length, value) {
  if (value.length > length) throw new Error('Tar field is too long');
  block.fill(0, offset, offset + length);
  block.write(value, offset, length, 'ascii');
}

export function parseTar(buffer) {
  const entries = [];
  let offset = 0;
  while (offset + BLOCK <= buffer.length) {
    const header = Buffer.from(buffer.subarray(offset, offset + BLOCK));
    if (header.every((byte) => byte === 0)) break;

    const rawName = fieldText(header, 0, 100);
    const prefix = fieldText(header, 345, 155);
    const name = prefix ? `${prefix}/${rawName}` : rawName;
    const mode = octal(header, 100, 8, 'mode');
    const size = octal(header, 124, 12, 'size');
    const type = String.fromCharCode(header[156] === 0 ? 0x30 : header[156]);
    if (type !== '0' && type !== '5') {
      throw new Error(`Unsupported tar entry type ${JSON.stringify(type)} for ${name}`);
    }
    const dataStart = offset + BLOCK;
    const dataEnd = dataStart + size;
    if (dataEnd > buffer.length) throw new Error(`Truncated tar entry: ${name}`);
    entries.push({ header, name, mode, type, data: Buffer.from(buffer.subarray(dataStart, dataEnd)) });
    offset = dataStart + Math.ceil(size / BLOCK) * BLOCK;
  }
  return entries;
}

export function rebuildTar(entries) {
  const parts = [];
  for (const entry of entries) {
    const header = Buffer.from(entry.header);
    writeField(header, 100, 8, `${entry.mode.toString(8).padStart(7, '0')}\0`);
    writeField(header, 124, 12, `${entry.data.length.toString(8).padStart(11, '0')}\0`);
    header.fill(0x20, 148, 156);
    let sum = 0;
    for (const byte of header) sum += byte;
    writeField(header, 148, 8, `${sum.toString(8).padStart(6, '0')}\0 `);
    parts.push(header, entry.data);
    const padding = (BLOCK - (entry.data.length % BLOCK)) % BLOCK;
    if (padding) parts.push(Buffer.alloc(padding));
  }
  parts.push(Buffer.alloc(BLOCK * 2));
  return Buffer.concat(parts);
}

// AOT 可执行文件必须保持可执行；其余普通文件归一为 0644，目录 0755。
const EXECUTABLE_PATHS = new Set(['runtime/server/index']);

export function normalizeFpk(fpkPath) {
  const before = readFileSync(fpkPath);
  const outerIsGzip = before[0] === 0x1f && before[1] === 0x8b;
  const outer = parseTar(outerIsGzip ? gunzipSync(before) : before);
  const app = outer.find((entry) => entry.name === 'app.tgz');
  if (!app) throw new Error('FPK does not contain app.tgz');
  if (app.data[0] !== 0x1f || app.data[1] !== 0x8b) throw new Error('app.tgz is not gzip-compressed');

  const inner = parseTar(gunzipSync(app.data)).map((entry) => ({
    ...entry,
    mode: entry.type === '5' ? 0o755 : EXECUTABLE_PATHS.has(entry.name) ? 0o755 : 0o644
  }));
  app.data = gzipSync(rebuildTar(inner), { level: 9 });

  for (const entry of outer) {
    entry.mode = entry.type === '5' ? 0o755 : entry.name.startsWith('cmd/') ? 0o755 : 0o644;
  }
  const rebuilt = rebuildTar(outer);
  const after = outerIsGzip ? gzipSync(rebuilt, { level: 9 }) : rebuilt;
  writeFileSync(fpkPath, after);
  return { entries: outer.length, innerEntries: inner.length, bytes: after.length };
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (import.meta.url === invokedPath) {
  const fpkPath = resolve(process.argv[2] ?? 'four-seasons-card.fpk');
  const result = normalizeFpk(fpkPath);
  process.stdout.write(
    `Normalized permissions in ${fpkPath}: ${result.entries} outer entries, ${result.innerEntries} app entries, ${result.bytes} bytes.\n`
  );
}
