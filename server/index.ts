import { existsSync, lstatSync, unlinkSync } from 'node:fs'
import { createServer } from 'node:http'
import { runHealthcheck } from './healthcheck-core.js'
import { loadConfig } from './config.js'
import { createRequestHandler } from './http.js'
import { createLogger } from './logger.js'

const logger = createLogger()

function removeOwnSocket(socketPath: string): void {
  if (process.platform === 'win32') return
  try {
    const info = lstatSync(socketPath)
    if (!info.isSocket()) throw new Error('GATEWAY_SOCKET path exists and is not a socket')
    unlinkSync(socketPath)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}

function main(): void {
  const config = loadConfig(process.env)
  if (!existsSync(`${config.webRoot}/index.html`)) {
    throw new Error(`Built web assets are missing from ${config.webRoot}`)
  }

  const handle = createRequestHandler({ config, logger })
  const server = createServer((req, res) => {
    void handle(req, res)
  })
  let stopping = false

  const shutdown = (signal: string): void => {
    if (stopping) return
    stopping = true
    logger.info(`shutdown signal=${signal}`)
    const timer = setTimeout(() => {
      server.closeAllConnections()
      process.exit(0)
    }, 5000)
    timer.unref()
    server.close(() => {
      try {
        removeOwnSocket(config.gatewaySocket)
      } catch {
        // 退出阶段清理 Socket 失败不影响进程结束
      }
      process.exit(0)
    })
  }

  process.once('SIGTERM', () => shutdown('SIGTERM'))
  process.once('SIGINT', () => shutdown('SIGINT'))

  server.on('error', (error) => {
    logger.error(`server_error name=${error.name}`)
    process.exitCode = 1
  })
  removeOwnSocket(config.gatewaySocket)
  server.listen(config.gatewaySocket, () => {
    logger.info(`listening prefix=${config.gatewayPrefix}`)
  })
}

if (process.argv[2] === '--healthcheck') {
  const socketPath = process.argv[3]
  if (!socketPath) {
    process.stderr.write('usage: index --healthcheck <socket-path>\n')
    process.exit(1)
  }
  runHealthcheck(socketPath)
    .then((ok) => process.exit(ok ? 0 : 1))
    .catch(() => process.exit(1))
} else {
  try {
    main()
  } catch (error) {
    logger.error(`startup_failed name=${error instanceof Error ? error.name : 'UnknownError'}`)
    process.exit(1)
  }
}
