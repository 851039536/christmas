/**
 * 可选的 Bun AOT 构建：把已编译的服务端 dist/server/index.js 编译成内置 Bun
 * 运行时的独立可执行文件。
 *
 * Bun 1.5 的 --aot 不能跨平台编译，只能在目标平台本机运行；fnOS 包需要
 * x86_64 Linux（fnOS 设备、Linux 容器或 Linux CI）。--trim 依赖静态分析，
 * 改代码或升级 Bun 后必须对生成的可执行文件做冒烟测试。
 *
 * 产物：dist/aot/server/index（Windows 宿主为 index.exe）
 */
import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const PROJECT_ROOT = resolve(import.meta.dirname, '..');

export function aotBinaryName(platform = process.platform) {
  return platform === 'win32' ? 'index.exe' : 'index';
}

function bunVersion() {
  const result = spawnSync('bun', ['--version'], { encoding: 'utf8' });
  if (result.error) throw new Error(`could not run Bun: ${result.error.message}`);
  if (result.status !== 0) throw new Error('could not read the Bun version');
  return result.stdout.trim();
}

export async function buildAotServer(options = {}) {
  const projectRoot = resolve(options.projectRoot ?? PROJECT_ROOT);
  const outDir = resolve(options.outDir ?? join(projectRoot, 'dist', 'aot', 'server'));
  const binaryPath = join(outDir, aotBinaryName());
  const entry = join(projectRoot, 'dist', 'server', 'index.js');
  if (!existsSync(entry)) {
    throw new Error(`missing ${entry}; run the normal build first (npm run build)`);
  }

  const version = bunVersion();
  const versionMatch = /^(\d+)\.(\d+)\.\d+/.exec(version);
  if (
    !versionMatch ||
    Number(versionMatch[1]) < 1 ||
    (Number(versionMatch[1]) === 1 && Number(versionMatch[2]) < 5)
  ) {
    throw new Error(`Bun 1.5 or newer is required for --aot (found ${version})`);
  }

  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });

  const result = spawnSync(
    'bun',
    ['build', entry, '--compile', '--aot', '--trim', `--outfile=${binaryPath}`],
    { cwd: projectRoot, stdio: 'inherit' }
  );
  if (result.error) throw new Error(`could not run Bun: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`Bun AOT build failed with exit code ${result.status}`);
  if (!existsSync(binaryPath)) throw new Error(`Bun AOT build did not produce ${binaryPath}`);

  const size = statSync(binaryPath).size;
  return { outDir, binaryPath, size, bunVersion: version };
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (import.meta.url === invokedPath) {
  buildAotServer()
    .then(({ binaryPath, size, bunVersion: version }) => {
      console.log(`Bun ${version} AOT server: ${binaryPath} (${size} bytes)`);
      console.log('Run "node scripts/smoke-dist.mjs --aot" to test the host binary, or "node scripts/pack-aot.mjs" on Linux x64.');
    })
    .catch((error) => {
      console.error(`AOT build failed: ${error.message}`);
      process.exitCode = 1;
    });
}
