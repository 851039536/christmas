import { dirname, isAbsolute, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const APP_NAME = 'four-seasons-card'
export const APP_BASE_PATH = `/app/${APP_NAME}`

export interface AppConfig {
  gatewayPrefix: string
  gatewaySocket: string
  webRoot: string
}

function validatePrefix(value: string): string {
  const prefix = value.replace(/\/+$/, '')
  if (!/^\/app\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(prefix)) {
    throw new Error('GATEWAY_PREFIX must be an /app/<name> path without traversal')
  }
  return prefix
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const gatewayPrefix = validatePrefix(env.GATEWAY_PREFIX ?? APP_BASE_PATH)
  const gatewaySocket = env.GATEWAY_SOCKET ?? '/app/target/app.sock'
  if (!isAbsolute(gatewaySocket) && !isNamedPipe(gatewaySocket)) {
    throw new Error('GATEWAY_SOCKET must be an absolute path')
  }
  if (gatewaySocket.includes('\0')) throw new Error('GATEWAY_SOCKET must not contain NUL')

  // 本地直接运行 dist/server/index.js 时 Web 产物在同级 ../web；
  // AOT 可执行文件没有可用的脚本路径，飞牛上始终由 cmd/main 传入 WEB_ROOT。
  const defaultWebRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'web')

  return {
    gatewayPrefix,
    gatewaySocket,
    webRoot: env.WEB_ROOT ? resolve(env.WEB_ROOT) : defaultWebRoot
  }
}

function isNamedPipe(value: string): boolean {
  return process.platform === 'win32' && /^\\\\[.?]\\pipe\\[^\\]+$/.test(value)
}
