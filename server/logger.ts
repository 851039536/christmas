export interface Logger {
  info(message: string): void
  error(message: string): void
}

/** 输出由 cmd/main 重定向到 ${TRIM_PKGVAR}/app.log，不写文件、不写敏感信息 */
export function createLogger(stream: { write(chunk: string): void } = process.stdout): Logger {
  const write = (level: string, message: string): void => {
    stream.write(`${new Date().toISOString()} ${level} ${message}\n`)
  }
  return {
    info: (message) => write('INFO', message),
    error: (message) => write('ERROR', message)
  }
}
