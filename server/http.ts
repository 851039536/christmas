import { createReadStream } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import type { AppConfig } from './config.js'
import type { Logger } from './logger.js'

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8'
}

/** 只允许根路径（空数组）或普通文件分段；点段、隐藏文件、反斜杠与控制字符一律拒绝 */
export function decodeSegments(pathname: string): string[] | null {
  if (!pathname.startsWith('/')) return null
  const raw = pathname.slice(1)
  if (raw === '') return []
  const segments: string[] = []
  for (const part of raw.split('/')) {
    let decoded: string
    try {
      decoded = decodeURIComponent(part)
    } catch {
      return null
    }
    if (decoded === '' || decoded === '.' || decoded === '..' || decoded.startsWith('.')) return null
    // 冒号在 Windows 上可指向备用数据流，控制字符与反斜杠不应出现在静态文件名里
    if (/[\\:/]/.test(decoded)) return null
    for (let index = 0; index < decoded.length; index += 1) {
      const code = decoded.charCodeAt(index)
      if (code < 0x20 || code === 0x7f) return null
    }
    segments.push(decoded)
  }
  return segments
}

export function isInside(child: string, parent: string): boolean {
  const rel = relative(parent, child)
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}

export function contentTypeFor(filePath: string): string {
  const match = /\.[A-Za-z0-9]+$/.exec(filePath)
  return (match && MIME_TYPES[match[0].toLowerCase()]) ?? 'application/octet-stream'
}

export function cacheControlFor(filePath: string): string {
  if (filePath === 'index.html') return 'no-cache'
  if (filePath.startsWith('assets/')) return 'public, max-age=31536000, immutable'
  if (filePath.startsWith('photos/')) return 'public, max-age=3600'
  return 'no-cache'
}

/** 哈希路由用不到深链，但缺文件时只有带哈希前缀的资源才应返回 404 */
export function allowsSpaFallback(segments: string[]): boolean {
  if (segments.length === 0) return false
  const first = segments[0]
  return first !== 'assets' && first !== 'photos'
}

function sendText(res: ServerResponse, status: number, body: string, headers: Record<string, string> = {}): void {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    ...headers
  })
  res.end(body)
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff'
  })
  res.end(body)
}

async function streamFile(
  req: IncomingMessage,
  res: ServerResponse,
  absolutePath: string,
  relativePath: string
): Promise<void> {
  const info = await stat(absolutePath)
  if (!info.isFile()) throw new Error('not a file')
  res.writeHead(200, {
    'Content-Type': contentTypeFor(relativePath),
    'Content-Length': info.size,
    'Cache-Control': cacheControlFor(relativePath),
    'Last-Modified': info.mtime.toUTCString(),
    'X-Content-Type-Options': 'nosniff'
  })
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  await new Promise<void>((resolveDone, rejectDone) => {
    const stream = createReadStream(absolutePath)
    stream.on('error', rejectDone)
    stream.on('end', () => resolveDone())
    stream.pipe(res)
  })
}

export interface RequestHandlerOptions {
  config: AppConfig
  logger: Logger
}

export function createRequestHandler(options: RequestHandlerOptions): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  const { config, logger } = options
  const prefix = config.gatewayPrefix
  const rootPromise = realpath(config.webRoot)

  /** 返回根目录内真实路径；resolve 越界、符号链接逃逸或不存在都返回 null */
  const locate = async (root: string, relativePath: string): Promise<string | null> => {
    const candidate = resolve(root, relativePath)
    if (!isInside(candidate, root)) return null
    let real: string
    try {
      real = await realpath(candidate)
    } catch {
      return null
    }
    return isInside(real, root) ? real : null
  }

  const serveStatic = async (
    req: IncomingMessage,
    res: ServerResponse,
    segments: string[]
  ): Promise<void> => {
    const root = await rootPromise
    let target = segments.length === 0 ? 'index.html' : segments.join('/')
    let absolute = await locate(root, target)
    if (!absolute) {
      if (!allowsSpaFallback(segments)) {
        sendText(res, 404, 'Not Found')
        return
      }
      target = 'index.html'
      absolute = await locate(root, target)
      if (!absolute) {
        sendText(res, 404, 'Not Found')
        return
      }
    } else if (target !== 'index.html') {
      const info = await stat(absolute)
      if (!info.isFile()) {
        if (!allowsSpaFallback(segments)) {
          sendText(res, 404, 'Not Found')
          return
        }
        target = 'index.html'
        absolute = await locate(root, target)
        if (!absolute) {
          sendText(res, 404, 'Not Found')
          return
        }
      }
    }
    await streamFile(req, res, absolute, target)
  }

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const rawUrl = req.url ?? '/'
    let url: URL
    try {
      url = new URL(rawUrl, 'http://localhost')
    } catch {
      sendText(res, 400, 'Bad Request')
      return
    }
    const method = req.method ?? 'GET'

    if (url.pathname === '/healthz') {
      if (method !== 'GET' && method !== 'HEAD') {
        sendText(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' })
        return
      }
      sendJson(res, 200, { ok: true })
      return
    }

    if (url.pathname === prefix) {
      // base './' 要求页面 URL 以斜杠结尾，否则 ./assets/* 会解析到 /app/assets/*
      res.writeHead(308, {
        Location: `${prefix}/${url.search}`,
        'Cache-Control': 'no-cache',
        'Content-Length': 0
      })
      res.end()
      return
    }
    if (!url.pathname.startsWith(`${prefix}/`)) {
      sendText(res, 404, 'Not Found')
      return
    }
    if (method !== 'GET' && method !== 'HEAD') {
      sendText(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' })
      return
    }

    const segments = decodeSegments(url.pathname.slice(prefix.length))
    if (!segments) {
      sendText(res, 404, 'Not Found')
      return
    }
    await serveStatic(req, res, segments)
  }

  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    try {
      await handle(req, res)
    } catch (error) {
      const name = error instanceof Error ? error.name : 'UnknownError'
      logger.error(`request_failed path=${req.url ?? ''} error=${name}`)
      if (!res.headersSent) sendText(res, 500, 'Internal Server Error')
      else res.destroy()
    }
  }
}
