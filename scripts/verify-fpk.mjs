/**
 * 校验 scripts/pack-fnos.mjs 生成的 fnOS 原生 FPK：压缩包完整性、权限位、
 * 生命周期脚本、两种互斥的服务端布局与网关元数据。不能代替真机安装验收。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { parseTar } from './normalize-fpk.mjs';

const APP_NAME = 'four-seasons-card';
const GATEWAY_PREFIX = `/app/${APP_NAME}`;
const EXPECTED_DEPENDENCY = 'bunjs';
const LIFECYCLE_SCRIPTS = [
  'cmd/main',
  'cmd/install_init',
  'cmd/install_callback',
  'cmd/config_init',
  'cmd/config_callback',
  'cmd/upgrade_init',
  'cmd/upgrade_callback',
  'cmd/uninstall_init',
  'cmd/uninstall_callback'
];

function manifestFields(text) {
  return Object.fromEntries(
    text
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .filter((line) => line.trim() && !line.trim().startsWith('#'))
      .map((line) => {
        const separator = line.indexOf('=');
        return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
      })
  );
}

function parseJsonEntry(entries, name) {
  const entry = entries.get(name);
  if (!entry) throw new Error(`FPK is missing app entry ${name}`);
  try {
    return JSON.parse(entry.data.toString('utf8'));
  } catch (error) {
    throw new Error(`${name} is not valid JSON: ${error.message}`, { cause: error });
  }
}

/** 校验 x86_64 ELF 头，防止 AOT 可执行文件被截断或架构不匹配 */
function validateElfX64(buffer) {
  if (buffer.length < 64) return '文件过短';
  if (buffer[0] !== 0x7f || buffer[1] !== 0x45 || buffer[2] !== 0x4c || buffer[3] !== 0x46) {
    return '不是 ELF 文件';
  }
  if (buffer[4] !== 2) return '不是 64 位 ELF';
  if (buffer[5] !== 1) return '不是小端 ELF';
  if (buffer.readUInt16LE(18) !== 62) return `目标架构不是 x86_64（e_machine=${buffer.readUInt16LE(18)}）`;
  return null;
}

export function verifyFpk(fpkPath) {
  const bytes = readFileSync(fpkPath);
  if (bytes.length < 4) throw new Error('FPK is empty or truncated');
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) throw new Error('FPK is not gzip-compressed');
  const outer = parseTar(gunzipSync(bytes));
  const outerMap = new Map(outer.map((entry) => [entry.name, entry]));
  const appEntry = outerMap.get('app.tgz');
  if (!appEntry) throw new Error('FPK has no app.tgz');
  if (appEntry.data[0] !== 0x1f || appEntry.data[1] !== 0x8b) throw new Error('app.tgz is not gzip-compressed');
  const inner = parseTar(gunzipSync(appEntry.data));
  const innerMap = new Map(inner.map((entry) => [entry.name, entry]));

  // 两种互斥的服务端布局：默认 Bun 运行时布局（index.js + healthcheck.js）
  // 或可选的 AOT 独立可执行文件（runtime/server/index，同时提供 --healthcheck）。
  const hasAotServer = innerMap.has('runtime/server/index');
  const jsServerEntries = ['runtime/server/index.js', 'runtime/server/healthcheck.js'];
  const hasJsServer = jsServerEntries.every((name) => innerMap.has(name));
  if (hasAotServer && jsServerEntries.some((name) => innerMap.has(name))) {
    throw new Error('FPK must not mix the AOT executable and Bun .js server layout');
  }
  if (!hasAotServer && !hasJsServer) {
    throw new Error(
      'FPK must contain the normal Bun runtime server/index.js + healthcheck.js or the AOT runtime/server/index executable'
    );
  }
  const aot = hasAotServer;

  const manifestEntry = outerMap.get('manifest');
  if (!manifestEntry) throw new Error('FPK has no manifest');
  const manifest = manifestFields(manifestEntry.data.toString('utf8'));
  if (manifest.appname !== APP_NAME) throw new Error(`unexpected appname: ${manifest.appname}`);
  if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:[-+][0-9A-Za-z.-]+)?$/.test(manifest.version ?? '')) {
    throw new Error(`manifest version is not a package version: ${manifest.version}`);
  }
  if (!['all', 'x86', 'arm'].includes(manifest.platform)) {
    throw new Error(`manifest platform is invalid: ${manifest.platform}`);
  }
  const dependencies = String(manifest.install_dep_apps ?? '')
    .split(':')
    .map((item) => item.trim())
    .filter(Boolean);
  if (aot) {
    if (manifest.platform !== 'x86') {
      throw new Error('AOT FPK must declare platform=x86 (the Bun AOT executable is Linux x86_64 only)');
    }
    if (dependencies.includes(EXPECTED_DEPENDENCY)) {
      throw new Error('AOT FPK manifest must not declare the bunjs runtime dependency');
    }
  } else if (!dependencies.includes(EXPECTED_DEPENDENCY)) {
    throw new Error(`manifest install_dep_apps must include ${EXPECTED_DEPENDENCY}`);
  }
  if (manifest.micro_app !== 'true') throw new Error('manifest must declare micro_app=true for the gateway-hosted UI');

  for (const [name, entry] of outerMap) {
    if (entry.type === '5') {
      if (entry.mode !== 0o755) throw new Error(`directory mode is not 0755: ${name}`);
    } else if (name.startsWith('cmd/')) {
      if (entry.mode !== 0o755) throw new Error(`lifecycle script is not 0755: ${name}`);
    } else if (entry.mode !== 0o644) {
      throw new Error(`ordinary file mode is not 0644: ${name}`);
    }
  }
  for (const [name, entry] of innerMap) {
    const expected = entry.type === '5' ? 0o755 : name === 'runtime/server/index' ? 0o755 : 0o644;
    if (entry.mode !== expected) {
      throw new Error(`unexpected app archive mode: ${name} ${entry.mode.toString(8)}`);
    }
  }
  if (aot) {
    const entry = innerMap.get('runtime/server/index');
    if (entry.mode !== 0o755) throw new Error('AOT server executable must be executable (0755)');
    const reason = validateElfX64(entry.data);
    if (reason) throw new Error(`AOT server executable is not a complete x86_64 ELF binary: ${reason}`);
  }

  for (const required of [
    'manifest',
    'ICON.PNG',
    'ICON_256.PNG',
    'config/privilege',
    'config/resource',
    ...LIFECYCLE_SCRIPTS
  ]) {
    if (!outerMap.has(required)) throw new Error(`FPK is missing ${required}`);
  }
  const innerFiles = [...innerMap.entries()].filter(([, entry]) => entry.type !== '5').map(([name]) => name);
  for (const required of ['ui/config', 'runtime/web/index.html']) {
    if (!innerMap.has(required)) throw new Error(`FPK is missing app entry ${required}`);
  }
  if (!innerFiles.some((name) => name.startsWith('runtime/web/assets/') && name.endsWith('.js'))) {
    throw new Error('FPK is missing built web assets under runtime/web/assets/');
  }
  if (!innerFiles.some((name) => name.startsWith('runtime/web/photos/'))) {
    throw new Error('FPK is missing bundled photos under runtime/web/photos/');
  }
  for (const forbidden of ['app/docker/docker-compose.yaml', 'runtime/server/index.mjs']) {
    if (innerMap.has(forbidden)) throw new Error(`native FPK must not contain ${forbidden}`);
  }

  const privilege = parseJsonEntry(outerMap, 'config/privilege');
  if (privilege?.defaults?.['run-as'] !== 'package') {
    throw new Error('config/privilege must run the native app as the package user');
  }

  const ui = parseJsonEntry(innerMap, 'ui/config');
  const entry = ui?.['.url']?.[`${APP_NAME}.main`];
  if (!entry) throw new Error(`ui/config has no ${APP_NAME}.main entry`);
  if (entry.type !== 'iframe') throw new Error('gateway UI entry must be an iframe');
  if (entry.gatewayPrefix !== GATEWAY_PREFIX) throw new Error('gatewayPrefix does not match the app name');
  if (entry.gatewaySocket !== 'app.sock') throw new Error('gatewaySocket must be app.sock');
  if (entry.url !== GATEWAY_PREFIX) throw new Error('ui/config url must be the gateway prefix');
  if (entry.allUsers !== true) throw new Error('gateway UI entry must be available to all users');

  const mainScript = outerMap.get('cmd/main').data.toString('utf8');
  if (aot) {
    if (!/runtime\/server\/index(?!\.js)/.test(mainScript)) {
      throw new Error('cmd/main must launch the AOT runtime/server/index executable');
    }
    if (!mainScript.includes('--healthcheck')) {
      throw new Error('cmd/main must use the AOT server --healthcheck mode');
    }
  } else {
    if (!mainScript.includes('runtime/server/index.js')) {
      throw new Error('cmd/main must launch runtime/server/index.js');
    }
    if (!mainScript.includes('bunjs') || !/\bbun\s+"/.test(mainScript)) {
      throw new Error('cmd/main must use the fnOS Bun runtime dependency');
    }
  }

  return {
    appName: manifest.appname,
    version: manifest.version,
    platform: manifest.platform,
    dependency: aot ? 'none' : EXPECTED_DEPENDENCY,
    mode: aot ? 'aot' : 'bun',
    outerEntries: outer.length,
    appEntries: inner.length
  };
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (import.meta.url === invokedPath) {
  try {
    const fpkPath = process.argv[2];
    if (!fpkPath) throw new Error('usage: verify-fpk.mjs <file.fpk>');
    const result = verifyFpk(resolve(fpkPath));
    process.stdout.write(
      `FPK verified: ${result.appName} ${result.version}, platform=${result.platform}, mode=${result.mode}, ` +
        `dependency=${result.dependency}, ${result.outerEntries} outer entries, ${result.appEntries} app entries.\n`
    );
  } catch (error) {
    process.stderr.write(`FPK verification failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}
