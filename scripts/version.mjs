/**
 * 保持 manifest 与 package.json 的应用版本一致，打包时默认把补丁号 +1。
 * 依赖版本不在同步范围内。
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const PROJECT_ROOT = resolve(import.meta.dirname, '..');
const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function incrementPatchVersion(version) {
  const match = SEMVER_PATTERN.exec(version);
  if (!match) throw new Error(`invalid app version: ${version}`);
  const patch = Number(match[3]) + 1;
  if (!Number.isSafeInteger(patch)) throw new Error(`app version patch is too large to increment: ${version}`);
  return `${match[1]}.${match[2]}.${patch}`;
}

export async function readProjectVersions(projectRoot = PROJECT_ROOT) {
  const root = resolve(projectRoot);
  const manifest = await readFile(join(root, 'manifest'), 'utf8');
  const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  return {
    manifest: /^version=(.+)$/m.exec(manifest)?.[1]?.trim(),
    packageJson: packageJson.version
  };
}

function assertConsistentVersions(versions) {
  const labels = { manifest: 'manifest version', packageJson: 'package.json version' };
  const missing = Object.entries(versions).filter(([, value]) => !value);
  if (missing.length > 0) {
    throw new Error(`missing app version fields: ${missing.map(([key]) => labels[key]).join(', ')}`);
  }
  const unique = new Set(Object.values(versions));
  if (unique.size !== 1) {
    const detail = Object.entries(versions)
      .map(([key, value]) => `${labels[key]}=${value}`)
      .join(', ');
    throw new Error(`app version fields are out of sync: ${detail}`);
  }
  return [...unique][0];
}

/** 递增补丁版本并同时写回 manifest 与 package.json；全部校验通过后才落盘 */
export async function bumpPatchVersion(projectRoot = PROJECT_ROOT) {
  const root = resolve(projectRoot);
  const manifestPath = join(root, 'manifest');
  const packagePath = join(root, 'package.json');
  const manifest = await readFile(manifestPath, 'utf8');
  const packageText = await readFile(packagePath, 'utf8');
  let packageJson;
  try {
    packageJson = JSON.parse(packageText);
  } catch (error) {
    throw new Error(`could not read package version fields: ${error.message}`, { cause: error });
  }
  const previous = assertConsistentVersions({
    manifest: /^version=(.+)$/m.exec(manifest)?.[1]?.trim(),
    packageJson: packageJson.version
  });
  const next = incrementPatchVersion(previous);

  const nextManifest = manifest.replace(/^version=.*$/m, `version=${next}`);
  packageJson.version = next;
  const nextPackageText = `${JSON.stringify(packageJson, null, 2)}${packageText.endsWith('\n') ? '\n' : ''}`;
  if (nextManifest === manifest || nextPackageText === packageText) {
    throw new Error(`app version ${previous} could not be updated in every required file`);
  }
  await Promise.all([
    writeFile(manifestPath, nextManifest, 'utf8'),
    writeFile(packagePath, nextPackageText, 'utf8')
  ]);
  return { previous, next };
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (import.meta.url === invokedPath) {
  bumpPatchVersion()
    .then(({ previous, next }) => {
      console.log(`App version bumped: ${previous} -> ${next}`);
    })
    .catch((error) => {
      console.error(`Version bump failed: ${error.message}`);
      process.exitCode = 1;
    });
}
