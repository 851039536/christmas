import { spawn } from 'node:child_process';
import { join } from 'node:path';

/**
 * Vitest 5 在 Windows 下遇到小写盘符的工作目录（如 e:\...）时，
 * 会把自身模块按两种路径大小写解析，导致每个测试文件报
 * "Cannot read properties of undefined (reading 'config')"。
 * 这里只把盘符规范成大写后再启动 Vitest，其余参数原样透传。
 */
const cwd = process.cwd();
const normalizedCwd =
  process.platform === 'win32' ? cwd.replace(/^[a-z]:/, (drive) => drive.toUpperCase()) : cwd;

const vitestBin = join(normalizedCwd, 'node_modules', 'vitest', 'vitest.mjs');
const child = spawn(process.execPath, [vitestBin, ...process.argv.slice(2)], {
  cwd: normalizedCwd,
  stdio: 'inherit'
});

child.on('error', (error) => {
  console.error(error);
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
