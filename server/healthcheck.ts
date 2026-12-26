import { runHealthcheck } from './healthcheck-core.js'

const socketPath = process.argv[2]
if (!socketPath) {
  process.stderr.write('usage: healthcheck <socket-path>\n')
  process.exit(1)
}

runHealthcheck(socketPath)
  .then((ok) => process.exit(ok ? 0 : 1))
  .catch(() => process.exit(1))
