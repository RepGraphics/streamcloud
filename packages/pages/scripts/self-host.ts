import {createHash, randomBytes, timingSafeEqual} from 'node:crypto'
import {createReadStream, existsSync} from 'node:fs'
import {stat} from 'node:fs/promises'
import {createServer, type IncomingMessage, type ServerResponse} from 'node:http'
import {extname, resolve, sep} from 'node:path'
import {Readable} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import worker from '../src/index'
import {rendererPolicy} from '../../desktop-v3/shared/rendererpolicy'
import {isRpcPath} from '../src/rpcpolicy'

declare const __STATIC_ASSETS__: Record<string, {tag:string; gzip:boolean}>
const assets = new Map(Object.entries(__STATIC_ASSETS__))
const username = process.env.STREAMCLOUD_USERNAME
const password = process.env.STREAMCLOUD_PASSWORD
const host = process.env.STREAMCLOUD_HOST ?? '127.0.0.1'
const port = Number(process.env.STREAMCLOUD_PORT ?? 8787)
const secureCookieSetting = process.env.STREAMCLOUD_COOKIE_SECURE ?? 'false'
const root = resolve(__dirname, 'public')
const sessionLifetimeMs = 12 * 60 * 60 * 1000
const maxLoginAttempts = 5
const loginWindowMs = 15 * 60 * 1000
const maxLoginBodyBytes = 4096
const sessions = new Map<string, number>()
const failedLogins = new Map<string, {count: number; resetAt: number}>()

if (!username || username.includes(':') || !password) {
    throw new Error('Set STREAMCLOUD_USERNAME (without a colon) and STREAMCLOUD_PASSWORD before starting.')
}
if (secureCookieSetting !== 'true' && secureCookieSetting !== 'false') {
    throw new Error('STREAMCLOUD_COOKIE_SECURE must be true or false.')
}
if (host !== '127.0.0.1' && host !== '0.0.0.0') {
    throw new Error('STREAMCLOUD_HOST must be 127.0.0.1 or 0.0.0.0.')
}
if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('STREAMCLOUD_PORT must be an integer between 1 and 65535.')
}
if (!existsSync(resolve(root, 'home/index.html'))) {
    throw new Error('Missing the V3 static assets. Keep the public directory next to server.cjs.')
}

const digest = (value: Uint8Array) => createHash('sha256').update(value).digest()
const expected = digest(Buffer.from(username + ':' + password, 'utf8'))
const secureCookies = secureCookieSetting === 'true'
const contentTypes: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json',
    '.txt': 'text/plain; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.wasm': 'application/wasm',
}

const loginPage = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in · StreamCloud</title>
<style>
:root{color-scheme:dark;font:16px/1.5 system-ui,sans-serif;background:#10131a;color:#f5f7fb}
*{box-sizing:border-box}body{min-height:100vh;margin:0;display:grid;place-items:center;padding:24px}
main{width:min(100%,400px);padding:32px;border:1px solid #343b4b;border-radius:20px;background:#191e29}
h1{margin:0 0 8px;font-size:1.75rem}p{color:#c3cada}label{display:block;margin:20px 0 6px;font-weight:600}
input{width:100%;padding:12px;border:1px solid #596278;border-radius:9px;background:#10131a;color:inherit;font:inherit}
button{width:100%;margin-top:24px;padding:12px;border:0;border-radius:9px;background:#6968f5;color:white;font:inherit;font-weight:700;cursor:pointer}
.error{padding:10px;border-radius:8px;background:#48252d;color:#ffd9df}
</style>
</head>
<body>
<main>
<h1>StreamCloud</h1>
<p>Sign in to this private StreamCloud server.</p>
{{ERROR}}
<form action="/login" method="post">
<label for="username">Username</label>
<input id="username" name="username" autocomplete="username" required autofocus>
<label for="password">Password</label>
<input id="password" name="password" type="password" autocomplete="current-password" required>
<button type="submit">Continue</button>
</form>
</main>
</body>
</html>`
const logoutPage = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign out · StreamCloud</title>
<style>
:root{color-scheme:dark;font:16px/1.5 system-ui,sans-serif;background:#10131a;color:#f5f7fb}
body{min-height:100vh;margin:0;display:grid;place-items:center;padding:24px}
main{width:min(100%,400px);padding:32px;border:1px solid #343b4b;border-radius:20px;background:#191e29}
a,button{display:inline-block;margin:12px 12px 0 0;padding:10px 14px;border:0;border-radius:8px;background:#6968f5;color:white;font:inherit;text-decoration:none;cursor:pointer}
</style></head>
<body><main><h1>Sign out of StreamCloud?</h1>
<form action="/logout" method="post"><button type="submit">Sign out</button></form>
<a href="/home/">Cancel</a></main></body></html>`

function reply(response: ServerResponse, status: number, message: string) {
    response.writeHead(status, {'Content-Type': 'text/plain; charset=utf-8'})
    response.end(message)
}

function html(response: ServerResponse, method: string, status: number, body: string) {
    response.writeHead(status, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
        'X-Frame-Options': 'DENY',
    })
    response.end(method === 'HEAD' ? undefined : body)
}

function showLogin(response: ServerResponse, method: string, status = 200, failed = false) {
    const body = loginPage.replace('{{ERROR}}', failed
        ? '<p class="error" role="alert">Incorrect username or password.</p>'
        : '')
    html(response, method, status, body)
}

function redirect(response: ServerResponse, location: string, cookie?: string) {
    response.writeHead(303, {
        Location: location,
        ...(cookie ? {'Set-Cookie': cookie} : {}),
    })
    response.end()
}

function sameOrigin(request: IncomingMessage) {
    const origin = request.headers.origin
    const host = request.headers.host
    if (!origin || !host) return false
    try {
        const parsed = new URL(origin)
        return (parsed.protocol === 'http:' || parsed.protocol === 'https:')
            && parsed.origin === origin
            && parsed.host.toLowerCase() === host.toLowerCase()
    } catch {
        return false
    }
}

async function loginForm(request: IncomingMessage): Promise<URLSearchParams | undefined> {
    const type = request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase()
    const length = request.headers['content-length']
    if (type !== 'application/x-www-form-urlencoded' || !length || !/^\d+$/.test(length)
        || Number(length) > maxLoginBodyBytes) return undefined
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of request) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        size += bytes.length
        if (size > maxLoginBodyBytes) return undefined
        chunks.push(bytes)
    }
    if (size !== Number(length)) return undefined
    return new URLSearchParams(Buffer.concat(chunks).toString('utf8'))
}

function acceptsGzip(value = '') {
    return value.split(',').some(item => {
        const match = /^gzip(?:\s*;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?$/i.exec(item.trim())
        return match !== null && Number(match[1] ?? 1) > 0
    })
}

function clientKey(request: IncomingMessage) {
    return request.socket.remoteAddress ?? 'unknown'
}

function blockedUntil(request: IncomingMessage, now = Date.now()) {
    const key = clientKey(request)
    const attempts = failedLogins.get(key)
    if (!attempts || attempts.resetAt <= now) {
        failedLogins.delete(key)
        return 0
    }
    return attempts.count >= maxLoginAttempts ? attempts.resetAt : 0
}

function recordFailedLogin(request: IncomingMessage, now = Date.now()) {
    const key = clientKey(request)
    const current = failedLogins.get(key)
    const attempts = !current || current.resetAt <= now
        ? {count: 1, resetAt: now + loginWindowMs}
        : {count: current.count + 1, resetAt: current.resetAt}
    failedLogins.set(key, attempts)
    return attempts.count >= maxLoginAttempts
}

function sessionCookie(token: string, maxAge: number) {
    return `streamcloud_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`
        + (secureCookies ? '; Secure' : '')
}

function getSession(request: IncomingMessage) {
    const cookies = request.headers.cookie?.split(';') ?? []
    let token: string | undefined
    for (const cookie of cookies) {
        const [name, ...parts] = cookie.trim().split('=')
        if (name !== 'streamcloud_session') continue
        if (token !== undefined) return undefined
        token = parts.join('=')
    }
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return undefined
    const key = digest(Buffer.from(token, 'ascii')).toString('hex')
    const expiresAt = sessions.get(key)
    if (expiresAt === undefined) return undefined
    if (expiresAt <= Date.now()) {
        sessions.delete(key)
        return undefined
    }
    return key
}

function createSession() {
    const token = randomBytes(32).toString('base64url')
    const key = digest(Buffer.from(token, 'ascii')).toString('hex')
    const now = Date.now()
    for (const [session, expiry] of sessions) {
        if (expiry <= now) sessions.delete(session)
    }
    sessions.set(key, now + sessionLifetimeMs)
    return {token, key}
}

async function serve(request: IncomingMessage, response: ServerResponse) {
    response.setHeader('Cache-Control', 'private, no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    // Login and logout POSTs need their same-site Origin for the CSRF check.
    response.setHeader('Referrer-Policy', 'same-origin')
    response.setHeader('X-Frame-Options', 'DENY')
    response.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)')
    const target = request.url ?? ''
    if (!target.startsWith('/') || target.startsWith('//') || target.includes('\\')) {
        return reply(response, 400, 'Invalid request URL.')
    }
    const url = new URL(target, 'http://127.0.0.1')
    const method = request.method ?? 'GET'

    if (url.pathname === '/login') {
        const session = getSession(request)
        if (method === 'GET' || method === 'HEAD') {
            if (session) return redirect(response, '/home/')
            return showLogin(response, method)
        }
        if (method !== 'POST') {
            response.setHeader('Allow', 'GET, HEAD, POST')
            return reply(response, 405, 'Method Not Allowed')
        }
        if (!sameOrigin(request)) return reply(response, 403, 'Sign-in request must come from this site.')
        const blocked = blockedUntil(request)
        if (blocked) {
            response.setHeader('Retry-After', String(Math.ceil((blocked - Date.now()) / 1000)))
            return showLogin(response, method, 429, true)
        }
        const form = await loginForm(request)
        if (!form) return reply(response, 400, 'Invalid sign-in request.')
        const submittedUsername = form.get('username')
        const submittedPassword = form.get('password')
        if (form.getAll('username').length !== 1 || form.getAll('password').length !== 1
            || submittedUsername === null || submittedPassword === null) {
            return reply(response, 400, 'Invalid sign-in request.')
        }
        const supplied = digest(Buffer.from(submittedUsername + ':' + submittedPassword, 'utf8'))
        if (!timingSafeEqual(expected, supplied)) {
            if (recordFailedLogin(request)) {
                response.setHeader('Retry-After', String(Math.ceil(loginWindowMs / 1000)))
                return showLogin(response, method, 429, true)
            }
            return showLogin(response, method, 401, true)
        }
        failedLogins.delete(clientKey(request))
        const created = createSession()
        return redirect(response, '/home/',
            sessionCookie(created.token, Math.floor(sessionLifetimeMs / 1000)))
    }

    if (url.pathname === '/logout') {
        const session = getSession(request)
        if (method === 'GET' || method === 'HEAD') {
            if (!session) return redirect(response, '/login')
            return html(response, method, 200, logoutPage)
        }
        if (method !== 'POST') {
            response.setHeader('Allow', 'GET, HEAD, POST')
            return reply(response, 405, 'Method Not Allowed')
        }
        if (!sameOrigin(request)) return reply(response, 403, 'Sign-out request must come from this site.')
        if (session) sessions.delete(session)
        return redirect(response, '/login',
            'streamcloud_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'
                + (secureCookies ? '; Secure' : ''))
    }

    const session = getSession(request)
    if (!session) {
        if ((method === 'GET' || method === 'HEAD')
            && (url.pathname === '/' || request.headers.accept?.includes('text/html'))) {
            return showLogin(response, method)
        }
        response.writeHead(401, {'Content-Type': 'text/plain; charset=utf-8'})
        response.end(method === 'HEAD' ? undefined : 'Sign in to this StreamCloud server.')
        return
    }

    if (isRpcPath(url.pathname)) {
        const headers = new Headers()
        for (const [name, value] of Object.entries(request.headers)) {
            if (name !== 'authorization' && name !== 'cookie' && typeof value === 'string') headers.set(name, value)
        }
        const abort = new AbortController()
        response.once('close', () => abort.abort())
        const body = method === 'GET' || method === 'HEAD' ? undefined : Readable.toWeb(request)
        const input = new Request(url, {
            method, headers, body, signal: abort.signal, duplex: 'half',
        } as RequestInit)
        const output = await worker.fetch(input, undefined, undefined)
        response.writeHead(output.status, Object.fromEntries(output.headers))
        if (output.body && method !== 'HEAD') await pipeline(Readable.fromWeb(output.body), response)
        else response.end()
        return
    }

    if (method !== 'GET' && method !== 'HEAD') {
        response.setHeader('Allow', 'GET, HEAD')
        return reply(response, 405, 'GET or HEAD required.')
    }
    if (url.pathname === '/') {
        response.writeHead(302, {Location: '/home/'})
        return response.end()
    }
    let pathname: string
    try { pathname = decodeURIComponent(url.pathname) }
    catch { return reply(response, 400, 'Invalid asset path.') }
    if (pathname.includes('\\') || pathname.includes('\0')) return reply(response, 400, 'Invalid asset path.')
    const file = resolve(root, '.' + pathname)
    if (!file.startsWith(root + sep)) return reply(response, 404, 'Not Found')
    const found = await stat(file).catch(() => undefined)
    if (found?.isDirectory() && !pathname.endsWith('/')) {
        response.writeHead(308, {Location: url.pathname + '/' + url.search})
        return response.end()
    }
    const asset = found?.isDirectory() ? resolve(file, 'index.html') : file
    // Authentication has already succeeded. Revalidate even on a cache hit
    // so expired or signed-out sessions cannot reuse the previous response.
    const meta = assets.get(pathname)
    const gzip = meta?.gzip && acceptsGzip(request.headers['accept-encoding'])
    const representation = gzip ? asset + '.gz' : asset
    const info = await stat(representation).catch(() => undefined)
    if (!info?.isFile()) return reply(response, 404, 'Not Found')
    if (extname(asset) === '.html') response.setHeader('Content-Security-Policy', rendererPolicy)
    if (meta) {
        const etag = 'W/"' + meta.tag + '"'
        response.setHeader('ETag', etag)
        response.setHeader('Cache-Control', 'private, no-cache, must-revalidate')
        response.setHeader('Vary', 'Accept-Encoding')
        if (request.headers['if-none-match']?.split(',').some(value => value.trim() === etag)) {
            response.writeHead(304)
            return response.end()
        }
        if (gzip) response.setHeader('Content-Encoding', 'gzip')
    }
    response.writeHead(200, {
        'Content-Type': contentTypes[extname(asset)] ?? 'application/octet-stream',
        'Content-Length': info.size,
    })
    if (method === 'HEAD') response.end()
    else await pipeline(createReadStream(representation), response)
}

createServer({requestTimeout: 30_000}, (request, response) => {
    void serve(request, response).catch(() => {
        if (response.headersSent) response.destroy()
        else reply(response, 500, 'StreamCloud could not complete the request.')
    })
}).listen(port, host, () => {
    console.log('StreamCloud listening on http://' + host + ':' + port)
})
