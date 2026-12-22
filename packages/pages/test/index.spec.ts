import {afterAll, beforeAll, describe, expect, it} from 'vitest'
import {unstable_dev} from 'wrangler'

describe('StreamCloud Worker', () => {
    let server: Awaited<ReturnType<typeof unstable_dev>>

    beforeAll(async () => {
        server = await unstable_dev('src/index.ts', {
            config: './wrangler.jsonc',
            ip: '127.0.0.1', port: 0, local: true, persist: false,
            experimental: {disableExperimentalWarning: true, disableDevRegistry: true, watch: false},
        })
    }, 30000)
    afterAll(async () => { await server?.stop() })

    it('serves the exported app and redirects the root to Home', async () => {
        const root = await server.fetch('/', {redirect: 'manual'})
        expect(root.status).toBe(302)
        expect(new URL(root.headers.get('location')!).pathname).toBe('/home/')
        const home = await server.fetch('/home/')
        expect(home.status).toBe(200)
        expect(home.headers.get('content-security-policy')).toContain("script-src 'self';")
        expect(home.headers.get('content-security-policy')).toContain("frame-ancestors 'none'")
        expect(home.headers.get('permissions-policy')).toBe('camera=(), geolocation=(), microphone=(self)')
        expect(home.headers.get('x-content-type-options')).toBe('nosniff')
        expect(home.headers.get('referrer-policy')).toBe('same-origin')
        expect(await home.text()).toContain('__NEXT_DATA__')
        expect((await server.fetch('/unknown-route/')).status).toBe(404)
    })

    it('forwards a same-origin POST to the platform without caching it', async () => {
        const response = await server.fetch('/trpc/ping', {
            method: 'POST', headers: {'Content-Type': 'application/json', 'Sec-Fetch-Site': 'same-origin'}, body: 'null',
        })
        expect(response.status).toBe(200)
        expect(response.headers.get('cache-control')).toBe('no-store')
        expect(await response.json()).toEqual({result: {data: 'pong'}})
    })

    it.each([
        ['GET', '', 'same-origin', 405],
        ['POST', '?input=null', 'same-origin', 400],
        ['POST', '', 'cross-site', 403],
    ] as const)('rejects %s /trpc/ping%s from %s', async (method, query, site, status) => {
        const response = await server.fetch('/trpc/ping' + query, {
            method, headers: {'Content-Type': 'application/json', 'Sec-Fetch-Site': site},
        })
        expect(response.status).toBe(status)
        expect(response.headers.get('cache-control')).toBe('no-store')
    })
})
