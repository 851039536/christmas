/**
 * 构建飞牛 fnOS 原生 FPK：静态页面与照片随包放在 app/runtime/web，服务端
 * 默认使用 fnOS 的 bunjs 运行时（install_dep_apps=bunjs）。统一网关通过
 * ${TRIM_APPDEST}/app.sock 转发，不需要 Docker、媒体挂载或独立端口。
 *
 * CLI 默认把补丁版本 +1 并重新构建；--no-bump / PACK_NO_BUMP=1 同版本重打，
 * --no-build / PACK_NO_BUILD=1 复用已有 dist/。pack-fnos.bat 是薄包装。
 * 可选 AOT 变体由 scripts/pack-aot.mjs 生成，这里只处理默认包与共享的
 * stage/打包逻辑。
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, cp, copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { normalizeFpk } from './normalize-fpk.mjs';
import { verifyFpk } from './verify-fpk.mjs';
import { bumpPatchVersion } from './version.mjs';

const PROJECT_ROOT = resolve(import.meta.dirname, '..');
const FNPACK_WINDOWS = {
  url: 'https://static2.fnnas.com/fnpack/fnpack-1.3.4-windows-amd64',
  sha256: '26c2b71a39c6dd27f466caac9798976d9e20e415e379087f7dbda6f28dd60dea'
};
const FNPACK_LINUX_X64 = {
  url: 'https://static2.fnnas.com/fnpack/fnpack-1.3.4-linux-amd64',
  sha256: 'f1c8579c161b4dea79cbe193343a32a52b238a77312c73ade7672880408a0269'
};

function parseManifest(text) {
  const fields = {};
  for (const rawLine of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator < 1) continue;
    fields[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
  }
  return fields;
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function requireFile(filePath, message) {
  if (!existsSync(filePath)) throw new Error(message);
}

export function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.error) throw new Error(`could not run ${command}: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed with exit code ${result.status}`);
}

/** 有 npm 用 npm，否则用 bun 执行 package.json 的 build 脚本 */
export function runBuild(projectRoot) {
  console.log('Building web and server bundles...');
  const isWindows = process.platform === 'win32';
  const hasBun = spawnSync('bun', ['--version'], { stdio: 'ignore' }).status === 0;
  if (hasBun) {
    run('bun', ['run', 'build'], { cwd: projectRoot });
    return;
  }
  if (isWindows) {
    run(process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', 'npm run build'], { cwd: projectRoot });
    return;
  }
  run('npm', ['run', 'build'], { cwd: projectRoot });
}

async function resolveFnpack(projectRoot) {
  const supplied = process.env.FNPACK_PATH;
  if (supplied) {
    requireFile(supplied, `FNPACK_PATH does not exist: ${supplied}`);
    return resolve(supplied);
  }

  const localName = process.platform === 'win32' ? 'fnpack.exe' : 'fnpack';
  const localPath = join(projectRoot, '.fnpack-bin', localName);
  if (existsSync(localPath)) return localPath;

  const download = process.platform === 'win32'
    ? FNPACK_WINDOWS
    : process.platform === 'linux' && process.arch === 'x64'
      ? FNPACK_LINUX_X64
      : null;
  if (!download) {
    throw new Error('fnpack 1.3.4 was not found. Install it or set FNPACK_PATH=/path/to/fnpack.');
  }

  console.log(
    `fnpack 1.3.4 was not found; downloading the official ${process.platform === 'win32' ? 'Windows' : 'Linux x64'} binary...`
  );
  let response;
  try {
    response = await fetch(download.url);
  } catch {
    throw new Error('could not download fnpack 1.3.4. Download it manually and set FNPACK_PATH.');
  }
  if (!response.ok) throw new Error(`could not download fnpack 1.3.4 (HTTP ${response.status})`);
  const archive = Buffer.from(await response.arrayBuffer());
  const actual = sha256(archive);
  if (actual !== download.sha256) {
    throw new Error('downloaded fnpack failed its pinned SHA-256 check; set FNPACK_PATH to a verified 1.3.4 binary.');
  }
  await mkdir(join(projectRoot, '.fnpack-bin'), { recursive: true });
  await writeFile(localPath, archive);
  if (process.platform !== 'win32') await chmod(localPath, 0o755);
  return localPath;
}

function deployText(manifest, fpkName, aot) {
  return [
    aot ? '四季贺卡 - fnOS 安装包（Bun AOT 独立可执行版）' : '四季贺卡 - fnOS 安装包',
    `版本: ${manifest.version}，架构: x86_64`,
    '',
    `安装包: ${fpkName}`,
    '',
    '安装步骤:',
    '1. 把此 FPK 文件传到 fnOS（浏览器本地上传或 NAS 文件均可）。',
    '2. fnOS 应用中心 -> 手动安装 -> 选择这个 FPK。',
    '3. 安装完成后从桌面打开「四季贺卡」。页面与照片随包提供，飞牛端为只读浏览。',
    '   想更换照片请在构建机修改 public/photos/ 后重新构建并打包。',
    '',
    '运行依赖:',
    aot
      ? '- 本包是 Bun AOT 独立可执行版本（x86_64 Linux），已内置 Bun 运行时，manifest 不声明 bunjs 依赖。'
      : '- fnOS 应用中心需要安装 Bun 运行时（manifest 已声明 install_dep_apps=bunjs）。',
    '- 不需要 Docker 镜像、独立端口或 root 代理；统一网关通过应用目录下的 app.sock 转发。',
    '',
    '此 FPK 是无签名本地调试包，只用于本机测试，不用于正式发布。',
    `安装后若应用没有启动，先查看 fnOS 应用日志（\${TRIM_PKGVAR}/app.log）与 ${join('app/ui/config')} 的网关配置。`,
    ''
  ].join('\n');
}

export async function packFnos(options = {}) {
  const projectRoot = resolve(options.projectRoot ?? PROJECT_ROOT);
  const aot = options.aot === true;
  const manifestPath = join(projectRoot, 'manifest');
  const manifestText = await readFile(manifestPath, 'utf8');
  const manifest = parseManifest(manifestText);
  if (!manifest.appname || !manifest.version) throw new Error('manifest is missing appname or version');
  if (!['all', 'x86', 'arm'].includes(manifest.platform)) {
    throw new Error(`manifest platform must be all, x86 or arm; got ${manifest.platform}`);
  }
  if (aot) {
    if (process.platform !== 'linux' || process.arch !== 'x64') {
      throw new Error('AOT packaging requires x86_64 Linux (Bun 1.5 --aot cannot cross-compile)');
    }
    if (manifest.platform !== 'x86') {
      throw new Error('AOT packaging currently supports only the x86_64 FPK (manifest platform=x86)');
    }
  }

  const requiredFiles = aot
    ? ['dist/aot/server/index', 'dist/web/index.html']
    : ['dist/server/index.js', 'dist/server/healthcheck.js', 'dist/web/index.html'];
  const missingHint = aot
    ? 'Run "node scripts/pack-aot.mjs" on x86_64 Linux (it builds web, server and the AOT binary first).'
    : 'Run "npm run build" or use pack-fnos.bat.';
  for (const relative of requiredFiles) {
    requireFile(join(projectRoot, relative), `${relative} is missing. ${missingHint}`);
  }
  const photosDir = join(projectRoot, 'dist', 'web', 'photos');
  const photos = existsSync(photosDir) ? await readdir(photosDir) : [];
  if (photos.length === 0) {
    throw new Error('dist/web/photos is empty; put photos into public/photos/ and rebuild before packing');
  }

  const artifactsRoot = join(projectRoot, 'artifacts');
  const stage = join(artifactsRoot, aot ? '.fpk-stage-aot' : '.fpk-stage');
  const outputSuffix = aot ? '_aot' : '';
  const outputDir = join(artifactsRoot, `${manifest.appname}_${manifest.version}_fnos${outputSuffix}`);
  const finalName = `${manifest.appname}_${manifest.version}_fnos${outputSuffix}.fpk`;
  const finalPath = join(outputDir, finalName);
  let succeeded = false;

  await rm(stage, { recursive: true, force: true });
  await mkdir(stage, { recursive: true });
  await mkdir(outputDir, { recursive: true });

  try {
    for (const relative of ['manifest', 'ICON.PNG', 'ICON_256.PNG']) {
      await copyFile(join(projectRoot, relative), join(stage, relative));
    }
    if (aot) {
      // AOT 可执行文件内置 Bun，安装清单不能再要求 fnOS 安装 bunjs 运行时依赖
      const lines = manifestText.replace(/^\uFEFF/, '').split(/\r?\n/);
      const stripped = lines.filter((line) => !line.trim().startsWith('install_dep_apps='));
      if (stripped.length === lines.length) {
        throw new Error('manifest must declare install_dep_apps=bunjs for the normal package before packing AOT');
      }
      await writeFile(join(stage, 'manifest'), stripped.join('\n'), 'utf8');
    }
    for (const relative of ['config', 'cmd']) {
      await cp(join(projectRoot, relative), join(stage, relative), { recursive: true, force: true });
    }
    const stageApp = join(stage, 'app');
    await mkdir(stageApp, { recursive: true });
    await cp(join(projectRoot, 'app/ui'), join(stageApp, 'ui'), { recursive: true, force: true });

    const runtimeServer = join(stageApp, 'runtime', 'server');
    const runtimeWeb = join(stageApp, 'runtime', 'web');
    await mkdir(runtimeServer, { recursive: true });
    if (aot) {
      await copyFile(join(projectRoot, 'dist', 'aot', 'server', 'index'), join(runtimeServer, 'index'));
      await chmod(join(runtimeServer, 'index'), 0o755);
    } else {
      for (const file of ['index.js', 'healthcheck.js']) {
        await copyFile(join(projectRoot, 'dist', 'server', file), join(runtimeServer, file));
      }
    }
    await cp(join(projectRoot, 'dist', 'web'), runtimeWeb, { recursive: true, force: true });
    // cmd/* 依赖可执行位；Windows 上复制后权限不可靠，这里显式补齐
    for (const script of await readdir(join(stage, 'cmd'))) {
      await chmod(join(stage, 'cmd', script), 0o755).catch(() => undefined);
    }

    const fnpack = await resolveFnpack(projectRoot);
    console.log('Packing fpk with fnpack 1.3.4 (unsigned local build)...');
    run(fnpack, ['build', '--nosign'], { cwd: stage });

    const builtPath = join(stage, `${manifest.appname}.fpk`);
    requireFile(builtPath, 'fnpack finished without producing the expected FPK');
    normalizeFpk(builtPath);
    const summary = verifyFpk(builtPath);
    await copyFile(builtPath, finalPath);

    const fpkHash = sha256(await readFile(finalPath));
    await writeFile(join(outputDir, 'DEPLOY.txt'), deployText(manifest, finalName, aot), 'utf8');
    await writeFile(join(outputDir, 'SHA256SUMS.txt'), `${fpkHash}  ${finalName}\n`, 'utf8');

    const size = (await stat(finalPath)).size;
    console.log('');
    console.log('Done. The fnOS installer is:');
    console.log(`  ${finalPath}`);
    console.log(`  size: ${size} bytes, SHA-256: ${fpkHash}`);
    console.log(
      `  verified: ${summary.appName} ${summary.version}, platform=${summary.platform}, mode=${summary.mode}, appEntries=${summary.appEntries}`
    );
    console.log('Upload ONLY this FPK to fnOS App Center -> Manual Install.');
    console.log('The FPK is unsigned; use it for local testing only.');
    succeeded = true;
    return { fpkPath: finalPath, outputDir, size, sha256: fpkHash, mode: aot ? 'aot' : 'bun' };
  } finally {
    if (succeeded) await rm(stage, { recursive: true, force: true });
    else console.error(`Staging directory kept for debugging: ${stage}`);
  }
}

async function runPackagingCli() {
  const args = new Set(process.argv.slice(2));
  const skipBump = args.has('--no-bump') || process.env.PACK_NO_BUMP === '1';
  const skipBuild = args.has('--no-build') || process.env.PACK_NO_BUILD === '1';
  if (skipBump) {
    console.log('Keeping the current app version (--no-bump).');
  } else {
    const { previous, next } = await bumpPatchVersion(PROJECT_ROOT);
    console.log(`App version bumped: ${previous} -> ${next}`);
  }
  if (skipBuild) {
    console.log('Keeping existing dist/ (--no-build).');
  } else {
    runBuild(PROJECT_ROOT);
  }
  await packFnos();
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (import.meta.url === invokedPath) {
  runPackagingCli().catch((error) => {
    console.error(`Packaging failed: ${error.message}`);
    process.exitCode = 1;
  });
}
