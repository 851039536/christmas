/**
 * 生成 fnOS 应用图标（64 与 256 两种尺寸），只用 Node 内置 zlib。
 * 图案：米白纸面 + 旧金圆环 + 五角星，与页面主题一致。
 * 运行：node scripts/generate-icons.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0;
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function starPoints(cx, cy, outer, inner) {
  const points = [];
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? outer : inner;
    points.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
  }
  return points;
}

function insidePolygon(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function draw(size) {
  const pixels = Buffer.alloc(size * size * 4);
  const paper = [0xf7, 0xf4, 0xee];
  const gold = [0xb2, 0x91, 0x5a];
  const pine = [0x5c, 0x72, 0x62];
  const center = size / 2;
  const ringRadius = size * 0.4;
  const ringWidth = Math.max(1, size * 0.018);
  const star = starPoints(center, center * 0.98, size * 0.28, size * 0.115);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      let color = paper;
      const dist = Math.hypot(px - center, py - center);
      if (Math.abs(dist - ringRadius) <= ringWidth) color = gold;
      if (insidePolygon(star, px, py)) color = gold;
      // 左上角一小点松绿，避免只有纸色与金色
      if (Math.hypot(px - size * 0.28, py - size * 0.28) <= size * 0.045) color = pine;
      const offset = (y * size + x) * 4;
      pixels[offset] = color[0];
      pixels[offset + 1] = color[1];
      pixels[offset + 2] = color[2];
      pixels[offset + 3] = 255;
    }
  }
  return encodePng(size, pixels);
}

const targets = [
  [64, join(ROOT, 'ICON.PNG'), join(ROOT, 'app', 'ui', 'images', 'icon_64.png')],
  [256, join(ROOT, 'ICON_256.PNG'), join(ROOT, 'app', 'ui', 'images', 'icon_256.png')]
];
for (const [size, ...paths] of targets) {
  const png = draw(size);
  for (const target of paths) {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, png);
  }
  console.log(`icon ${size}x${size} -> ${paths.map((p) => p.slice(ROOT.length + 1)).join(', ')}`);
}
