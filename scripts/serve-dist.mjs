// Tiny static file server for the built SPA (used by Playwright and manual QA).
import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'

const root = resolve('dist')
const port = Number(process.env.PORT ?? 4173)
const host = process.env.HOST ?? '127.0.0.1'
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
}

const server = createServer((request, response) => {
  try {
    const urlPath = decodeURIComponent(new URL(request.url ?? '/', `http://${host}`).pathname)
    const relative = normalize(urlPath).replace(/^([/\\])+/, '')
    const target = resolve(join(root, relative))
    if (!target.startsWith(root)) {
      response.writeHead(403).end('Forbidden')
      return
    }
    const file = target && existsSync(target) && statSync(target).isFile() ? target : join(root, 'index.html')
    response.writeHead(200, {
      'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    })
    createReadStream(file).pipe(response)
  } catch (error) {
    response.writeHead(500).end(String(error))
  }
})

server.listen(port, host, () => {
  console.log(`Static preview: http://${host}:${port}`)
})
