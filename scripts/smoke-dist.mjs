/**
 * 用临时 Socket 启动构建后的只读服务，按网关请求路径做端到端冒烟：
 * 健康检查、前缀 308、首页/哈希资源/照片、404/405、路径穿越拒绝。
 * 默认模式运行 dist/server/index.js；--aot 运行 dist/aot/server/index[.exe]
 * 并追加检查可执行文件自带的 --healthcheck 模式。
 *
 * Windows 上 Node 使用命名管道（\\.\pipe\...），其他环境使用临时目录里的
 * Unix Socket 文件。
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const prefix = '/app/four-seasons-card';
const aotMode = process.argv.includes('--aot');
const runsOnBun = Boolean(process.versions.bun);
const isWindows = process.platform === 'win32';
const nonce = `${process.pid}-${Date.now()}`;
const socketPath =
  isWindows && !runsOnBun
    ? `\\\\.\\pipe\\four-seasons-card-smoke-${nonce}`
    : join(tmpdir(), `four-seasons-card-smoke-${nonce}.sock`);
const webRoot = join(root, 'dist', 'web');
const serverPath = aotMode
  ? join(root, 'dist', 'aot', 'server', isWindows ? 'index.exe' : 'index')
  : join(root, 'dist', 'server', 'index.js');

if (!existsSync(serverPath)) {
  console.error(
    `Missing ${serverPath}. ${aotMode ? 'Run "bun run build:aot" first.' : 'Run "npm run build" first.'}`
  );
  process.exit(1);
}

const sandbox = await mkdtemp(join(tmpdir(), 'four-seasons-card-smoke-'));
let child;
let childOutput = '';

function request(path, method = 'GET') {
  return new Promise((resolveRequest, rejectRequest) => {
    const req = http.request(
      { socketPath, path, method, headers: { Host: 'localhost' }, timeout: 5000 },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () =>
          resolveRequest({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks)
          })
        );
      }
    );
    req.on('timeout', () => req.destroy(new Error(`timeout ${method} ${path}`)));
    req.on('error', rejectRequest);
    req.end();
  });
}

function check(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`  ok  ${message}`);
}

async function waitForHealth() {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`server exited early (${child.exitCode}):\n${childOutput}`);
    }
    try {
      const response = await request('/healthz');
      if (response.status === 200) return;
    } catch {
      // 服务还没开始监听，继续轮询
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 100));
  }
  throw new Error(`health check timeout:\n${childOutput}`);
}

try {
  const command = aotMode
    ? serverPath
    : runsOnBun
      ? 'bun'
      : process.execPath;
  const args = aotMode ? [] : [serverPath];
  child = spawn(command, args, {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      GATEWAY_SOCKET: socketPath,
      GATEWAY_PREFIX: prefix,
      WEB_ROOT: webRoot
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', (chunk) => {
    childOutput += chunk;
  });
  child.stderr.on('data', (chunk) => {
    childOutput += chunk;
  });

  console.log(`Smoke testing ${aotMode ? 'AOT' : 'default'} server at ${socketPath}`);
  await waitForHealth();
  console.log('  ok  /healthz returns 200');

  const health = await request('/healthz');
  check(JSON.parse(health.body.toString('utf8')).ok === true, '/healthz body is {"ok":true}');

  const redirect = await request(`${prefix}?date=2026-04-01`);
  check(redirect.status === 308, 'prefix without slash redirects');
  check(redirect.headers.location === `${prefix}/?date=2026-04-01`, 'redirect keeps gateway prefix and query');

  const index = await request(`${prefix}/`);
  check(index.status === 200, 'GET / returns 200');
  check(String(index.headers['content-type']).includes('text/html'), 'index is HTML');
  check(index.headers['cache-control'] === 'no-cache', 'index is no-cache');
  check(index.body.toString('utf8').includes('<div id="root">'), 'index contains the app root');

  const assets = (await readdir(join(webRoot, 'assets'))).filter((name) => name.endsWith('.js'));
  if (assets.length === 0) throw new Error('dist/web/assets has no JS bundle');
  const asset = await request(`${prefix}/assets/${encodeURIComponent(assets[0])}`);
  check(asset.status === 200 && asset.body.length > 0, 'hashed asset is served');
  check(String(asset.headers['cache-control']).includes('immutable'), 'hashed asset is immutable');

  const photos = (await readdir(join(webRoot, 'photos'))).filter((name) => !name.startsWith('.'));
  if (photos.length === 0) throw new Error('dist/web/photos has no bundled photos');
  const photo = await request(`${prefix}/photos/${encodeURIComponent(photos[0])}`);
  check(photo.status === 200 && photo.body.length > 0, 'bundled photo is served');
  const expectedPhotoSize = (await readFile(join(webRoot, 'photos', photos[0]))).length;
  check(photo.body.length === expectedPhotoSize, 'photo body matches file size');

  const missingPhoto = await request(`${prefix}/photos/does-not-exist.jpg`);
  check(missingPhoto.status === 404, 'missing photo returns 404 without SPA fallback');
  const missingAsset = await request(`${prefix}/assets/does-not-exist.js`);
  check(missingAsset.status === 404, 'missing hashed asset returns 404');

  const head = await request(`${prefix}/assets/${encodeURIComponent(assets[0])}`, 'HEAD');
  check(head.status === 200 && head.body.length === 0, 'HEAD returns headers without body');

  const post = await request(`${prefix}/photos/${encodeURIComponent(photos[0])}`, 'POST');
  check(post.status === 405 && post.headers.allow === 'GET, HEAD', 'write methods return 405');

  const traversal = await request(`${prefix}/photos/%2e%2e%2f..%2f..%2fetc%2fpasswd`);
  check(traversal.status === 404, 'encoded traversal is rejected');
  const outside = await request(`/other/`);
  check(outside.status === 404, 'paths outside the gateway prefix return 404');

  if (aotMode) {
    const probe = spawnSync(serverPath, ['--healthcheck', socketPath], { encoding: 'utf8' });
    check(probe.status === 0, 'AOT --healthcheck exits 0 against the running socket');
  }

  console.log('Smoke test passed.');
} catch (error) {
  console.error(`Smoke test failed: ${error.message}`);
  if (childOutput) console.error(`Server output:\n${childOutput}`);
  process.exitCode = 1;
} finally {
  if (child && child.exitCode === null) {
    child.kill('SIGTERM');
    await Promise.race([
      new Promise((resolveExit) => child.once('exit', resolveExit)),
      new Promise((resolveTimeout) => setTimeout(resolveTimeout, 3000))
    ]);
    if (child.exitCode === null) child.kill('SIGKILL');
  }
  await rm(sandbox, { recursive: true, force: true });
  if (!(isWindows && !runsOnBun)) {
    await rm(socketPath, { force: true }).catch(() => undefined);
  }
}
