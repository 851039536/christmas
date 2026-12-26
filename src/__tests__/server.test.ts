import { promises as fs } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { APP_BASE_PATH, APP_NAME, loadConfig } from '../../server/config';
import { runHealthcheck } from '../../server/healthcheck-core';
import {
  allowsSpaFallback,
  cacheControlFor,
  contentTypeFor,
  createRequestHandler,
  decodeSegments
} from '../../server/http';

const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    const cleanup = cleanups.pop();
    if (cleanup) await cleanup();
  }
});

async function makeWebRoot(): Promise<string> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'christmas-web-'));
  await fs.mkdir(path.join(root, 'assets'), { recursive: true });
  await fs.mkdir(path.join(root, 'photos'), { recursive: true });
  await fs.writeFile(path.join(root, 'index.html'), '<!doctype html><title>card</title>');
  await fs.writeFile(path.join(root, 'assets', 'app-abc123.js'), 'export const ok = 1;');
  await fs.writeFile(path.join(root, 'photos', 'a.jpg'), Buffer.from([0xff, 0xd8, 0xff]));
  cleanups.push(() => fs.rm(root, { recursive: true, force: true }));
  return root;
}

async function rawStatus(base: string, rawPath: string): Promise<number> {
  return new Promise((resolveStatus, rejectStatus) => {
    const request = httpRequest(`${base}${rawPath}`, { method: 'GET' }, (response) => {
      response.resume();
      response.on('end', () => resolveStatus(response.statusCode ?? 0));
    });
    request.on('error', rejectStatus);
    request.end();
  });
}

async function startServer(webRoot: string): Promise<string> {
  const handler = createRequestHandler({
    config: { gatewayPrefix: APP_BASE_PATH, gatewaySocket: '/tmp/unused.sock', webRoot },
    logger: { info: () => undefined, error: () => undefined }
  });
  const server = createServer((req, res) => {
    void handler(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  cleanups.push(
    () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      })
  );
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

describe('loadConfig', () => {
  it('默认前缀与网关地址', () => {
    const config = loadConfig({});
    expect(config.gatewayPrefix).toBe('/app/four-seasons-card');
    expect(APP_NAME).toBe('four-seasons-card');
  });

  it('拒绝带穿越或非 /app 前缀', () => {
    expect(() => loadConfig({ GATEWAY_PREFIX: '/other/card' })).toThrow();
    expect(() => loadConfig({ GATEWAY_PREFIX: '/app/../etc' })).toThrow();
  });
});

describe('decodeSegments', () => {
  it('根路径返回空数组，普通路径按段解码', () => {
    expect(decodeSegments('/')).toEqual([]);
    expect(decodeSegments('/photos/%E5%85%A8%E5%AE%B6%E7%A6%8F.jpg')).toEqual(['photos', '全家福.jpg']);
    expect(decodeSegments('/assets/app-abc123.js')).toEqual(['assets', 'app-abc123.js']);
  });

  it('拒绝穿越、隐藏文件与非法编码', () => {
    for (const value of [
      '/../secret',
      '/photos/../index.html',
      '/photos/%2e%2e/index.html',
      '/photos/%2e%2e%2fsecret',
      '/photos/a%2fb.jpg',
      '/photos/a%5cb.jpg',
      '/photos/.secret',
      '/photos/a:b.jpg',
      '/photos//a.jpg',
      '/photos/a.jpg/',
      '/photos/%E0%A4%A.jpg',
      '/photos/%00.jpg'
    ]) {
      expect(decodeSegments(value), value).toBeNull();
    }
  });
});

describe('响应元数据', () => {
  it('缓存头按资源类型区分', () => {
    expect(cacheControlFor('index.html')).toBe('no-cache');
    expect(cacheControlFor('assets/app-abc123.js')).toContain('immutable');
    expect(cacheControlFor('photos/a.jpg')).toBe('public, max-age=3600');
    expect(cacheControlFor('favicon.ico')).toBe('no-cache');
  });

  it('MIME 按扩展名判断，未知扩展名回落 octet-stream', () => {
    expect(contentTypeFor('assets/app.js')).toContain('javascript');
    expect(contentTypeFor('photos/a.JPG')).toBe('image/jpeg');
    expect(contentTypeFor('assets/x.bin')).toBe('application/octet-stream');
  });

  it('哈希资源与照片缺文件不回退 index.html', () => {
    expect(allowsSpaFallback(['about'])).toBe(true);
    expect(allowsSpaFallback(['assets', 'missing.js'])).toBe(false);
    expect(allowsSpaFallback(['photos', 'missing.jpg'])).toBe(false);
    expect(allowsSpaFallback([])).toBe(false);
  });
});

describe('网关请求处理', () => {
  it('健康检查与只读静态资源', async () => {
    const base = await startServer(await makeWebRoot());

    const health = await fetch(`${base}/healthz`);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true });

    const redirect = await fetch(`${base}${APP_BASE_PATH}?date=2026-04-01`, { redirect: 'manual' });
    expect(redirect.status).toBe(308);
    expect(redirect.headers.get('location')).toBe(`${APP_BASE_PATH}/?date=2026-04-01`);

    const index = await fetch(`${base}${APP_BASE_PATH}/`);
    expect(index.status).toBe(200);
    expect(index.headers.get('cache-control')).toBe('no-cache');
    expect(await index.text()).toContain('card');

    const asset = await fetch(`${base}${APP_BASE_PATH}/assets/app-abc123.js`);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('content-type')).toContain('javascript');
    expect(asset.headers.get('cache-control')).toContain('immutable');
    expect(await asset.text()).toBe('export const ok = 1;');

    const photo = await fetch(`${base}${APP_BASE_PATH}/photos/a.jpg`);
    expect(photo.status).toBe(200);
    expect(photo.headers.get('content-type')).toBe('image/jpeg');
    expect((await photo.arrayBuffer()).byteLength).toBe(3);
  });

  it('HEAD 无正文；缺失资源 404，深链回落 index.html', async () => {
    const base = await startServer(await makeWebRoot());

    const head = await fetch(`${base}${APP_BASE_PATH}/assets/app-abc123.js`, { method: 'HEAD' });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe('');

    expect((await fetch(`${base}${APP_BASE_PATH}/assets/missing.js`)).status).toBe(404);
    expect((await fetch(`${base}${APP_BASE_PATH}/photos/missing.jpg`)).status).toBe(404);

    const fallback = await fetch(`${base}${APP_BASE_PATH}/about`);
    expect(fallback.status).toBe(200);
    expect(await fallback.text()).toContain('card');

    expect((await fetch(`${base}/other/`)).status).toBe(404);
    expect((await fetch(`${base}${APP_BASE_PATH}/..%2f..%2fetc/passwd`)).status).toBe(404);
    // WHATWG URL 会把 %2e%2e 归一成上级分段：前缀内的点段只会落到根目录文件，
    // 逃出网关前缀的请求则直接 404
    expect(await rawStatus(base, `${APP_BASE_PATH}/photos/%2e%2e/index.html`)).toBe(200);
    expect(await rawStatus(base, `${APP_BASE_PATH}/%2e%2e/%2e%2e/secret`)).toBe(404);
  });

  it('写方法一律 405，不允许伪造网关外路径', async () => {
    const base = await startServer(await makeWebRoot());
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const response = await fetch(`${base}${APP_BASE_PATH}/photos/a.jpg`, { method });
      expect(response.status).toBe(405);
      expect(response.headers.get('allow')).toBe('GET, HEAD');
    }
    expect((await fetch(`${base}${APP_BASE_PATH}/`, { method: 'POST' })).status).toBe(405);
    expect((await fetch(`${base}/healthz`, { method: 'POST' })).status).toBe(405);
  });

  it.skipIf(process.platform === 'win32')('符号链接不能逃出 Web 根目录', async () => {
    const root = await makeWebRoot();
    const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'christmas-outside-'));
    cleanups.push(() => fs.rm(outside, { recursive: true, force: true }));
    await fs.writeFile(path.join(outside, 'secret.txt'), 'secret');
    await fs.symlink(path.join(outside, 'secret.txt'), path.join(root, 'photos', 'link.txt'));
    const base = await startServer(root);
    expect((await fetch(`${base}${APP_BASE_PATH}/photos/link.txt`)).status).toBe(404);
  });
});

describe('runHealthcheck', () => {
  it.skipIf(process.platform === 'win32')('通过 Unix Socket 访问 /healthz', async () => {
    const root = await makeWebRoot();
    const socketDir = await fs.mkdtemp(path.join(os.tmpdir(), 'christmas-sock-'));
    cleanups.push(() => fs.rm(socketDir, { recursive: true, force: true }));
    const socketPath = path.join(socketDir, 'app.sock');
    const handler = createRequestHandler({
      config: { gatewayPrefix: APP_BASE_PATH, gatewaySocket: socketPath, webRoot: root },
      logger: { info: () => undefined, error: () => undefined }
    });
    const server = createServer((req, res) => {
      void handler(req, res);
    });
    await new Promise<void>((resolve) => server.listen(socketPath, resolve));
    cleanups.push(
      () =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
          server.closeAllConnections();
        })
    );
    expect(await runHealthcheck(socketPath)).toBe(true);
    expect(await runHealthcheck(path.join(socketDir, 'absent.sock'), 300)).toBe(false);
  });
});
