/**
 * 可选的 AOT 变体：把服务端编译成 Bun AOT 独立可执行文件并装入单独的 FPK。
 * 默认的 pack-fnos.mjs 仍生成依赖 fnOS bunjs 运行时的普通 FPK。
 *
 * Bun 1.5 的 --aot 不能跨平台编译，因此只能在 x86_64 Linux（fnOS、Linux
 * 容器或 Linux CI）上运行。产物是未签名的本地测试包：
 *   artifacts/four-seasons-card_<version>_fnos_aot/four-seasons-card_<version>_fnos_aot.fpk
 *
 * 用法：
 *   node scripts/pack-aot.mjs
 *   node scripts/pack-aot.mjs --no-bump
 *   node scripts/pack-aot.mjs --no-bump --no-build
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildAotServer } from './build-aot.mjs';
import { packFnos, runBuild } from './pack-fnos.mjs';
import { bumpPatchVersion } from './version.mjs';

const PROJECT_ROOT = resolve(import.meta.dirname, '..');

function assertSupportedHost() {
  if (process.platform !== 'linux' || process.arch !== 'x64') {
    throw new Error(
      'pack:aot requires x86_64 Linux because Bun 1.5 --aot cannot cross-compile. ' +
        'Run it on the fnOS device / a Linux x64 container / Linux CI, or use "node scripts/pack-fnos.mjs".'
    );
  }
}

async function runPackagingCli() {
  assertSupportedHost();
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
    console.log('Keeping existing dist/ and dist/aot/ (--no-build).');
  } else {
    runBuild(PROJECT_ROOT);
    console.log('Compiling the server with Bun AOT...');
    const built = await buildAotServer({ projectRoot: PROJECT_ROOT });
    console.log(`AOT server: ${built.binaryPath} (${built.size} bytes)`);
  }
  await packFnos({ aot: true });
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (import.meta.url === invokedPath) {
  runPackagingCli().catch((error) => {
    console.error(`AOT packaging failed: ${error.message}`);
    process.exitCode = 1;
  });
}
