import http from 'node:http'

/**
 * 向同一 Socket 的 /healthz 发本地请求；AOT 可执行文件通过
 * `--healthcheck <socket-path>` 复用这段逻辑，无需再随包一份运行时。
 */
export function runHealthcheck(socketPath: string, timeoutMs = 2000): Promise<boolean> {
  return new Promise((resolveResult) => {
    let settled = false
    const finish = (ok: boolean): void => {
      if (settled) return
      settled = true
      resolveResult(ok)
    }

    const request = http.request(
      { socketPath, path: '/healthz', method: 'GET', timeout: timeoutMs },
      (response) => {
        let body = ''
        response.setEncoding('utf8')
        response.on('data', (chunk: string) => {
          body += chunk
        })
        response.on('error', () => finish(false))
        response.on('end', () => {
          try {
            const parsed: unknown = JSON.parse(body)
            const ok =
              response.statusCode === 200 &&
              typeof parsed === 'object' &&
              parsed !== null &&
              (parsed as { ok?: unknown }).ok === true
            finish(ok)
          } catch {
            finish(false)
          }
        })
      }
    )
    request.on('timeout', () => request.destroy(new Error('timeout')))
    request.on('error', () => finish(false))
    request.end()
  })
}
