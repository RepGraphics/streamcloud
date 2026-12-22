const assert = require('node:assert/strict')
const {spawn, spawnSync} = require('node:child_process')
const {once} = require('node:events')
const {createServer} = require('node:net')
const {resolve} = require('node:path')
const {test} = require('node:test')

const server = resolve(__dirname, '../dist/self-host/server.cjs')
const username = 'preview'
const password = 'test-fixture-only'

test('self-host with missing credentials exits before serving', () => {
    const env = {...process.env, STREAMCLOUD_USERNAME: '', STREAMCLOUD_PASSWORD: ''}
    const result = spawnSync(process.execPath, [server], {env, encoding: 'utf8', timeout: 5000})
    assert.equal(result.status, 1)
    assert.match(result.stderr, /Set STREAMCLOUD_USERNAME/)
})

test('invalid bind addresses cannot turn the HTTP listener into a named pipe', () => {
    const env = {
        ...process.env,
        STREAMCLOUD_USERNAME: username,
        STREAMCLOUD_PASSWORD: password,
        STREAMCLOUD_HOST: 'invalid-host',
    }
    const result = spawnSync(process.execPath, [server], {env, encoding:'utf8', timeout:5000})
    assert.equal(result.status, 1)
    assert.match(result.stderr, /STREAMCLOUD_HOST must be/)
})

test('site credentials protect pages, assets and Xbox RPC with an expiring session', {timeout: 15000}, async t => {
    const portFinder = createServer()
    portFinder.listen(0, '127.0.0.1')
    await once(portFinder, 'listening')
    const port = portFinder.address().port
    await new Promise(resolve => portFinder.close(resolve))

    const env = {
        ...process.env,
        STREAMCLOUD_USERNAME: username,
        STREAMCLOUD_PASSWORD: password,
        STREAMCLOUD_COOKIE_SECURE: 'true',
        STREAMCLOUD_PORT: String(port),
    }
    delete env.STREAMCLOUD_HOST
    const fixture = resolve(__dirname, 'remote-play.fixture.cjs')
    const child = spawn(process.execPath, ['--require', fixture, server], {env, stdio: ['ignore', 'pipe', 'inherit']})
    t.after(() => child.kill())
    await Promise.race([
        once(child.stdout, 'data').then(([line]) => {
            assert.equal(line.toString().trim(), 'StreamCloud listening on http://127.0.0.1:' + port)
        }),
        once(child, 'exit').then(([code]) => { throw Error('Self-host stopped with code ' + code) }),
    ])

    const root = 'http://127.0.0.1:' + port
    const get = (route, cookie) => fetch(root + route, {
        redirect:'manual',
        headers:{...cookie && {cookie}, ...(route === '/home/' && {accept:'text/html'})},
    })
    const login = (user, pass, origin = root) => fetch(root + '/login', {
        method:'POST',
        redirect:'manual',
        headers:{
            'Content-Type':'application/x-www-form-urlencoded',
            ...origin && {origin},
        },
        body:new URLSearchParams({username:user, password:pass}),
    })
    const loginPage = await get('/home/')
    assert.equal(loginPage.status, 200)
    assert.match(loginPage.headers.get('content-security-policy'), /form-action 'self'/)
    assert.equal(loginPage.headers.get('referrer-policy'), 'same-origin')
    assert.match(loginPage.headers.get('cache-control'), /no-store/)
    assert.match(await loginPage.text(), /Sign in to this private StreamCloud server/)
    assert.equal(loginPage.headers.get('www-authenticate'), null)

    const assetDenied = await get('/images/streamcloud.svg')
    assert.equal(assetDenied.status, 401)
    assert.equal((await login(username, 'mistyped')).status, 401)
    assert.equal((await login(username, 'mistyped')).headers.get('set-cookie'), null)
    assert.equal((await login(username, password, 'https://other.example')).status, 403)

    const signedIn = await login(username, password)
    assert.equal(signedIn.status, 303)
    assert.equal(signedIn.headers.get('location'), '/home/')
    const setCookie = signedIn.headers.get('set-cookie')
    assert.match(setCookie, /^streamcloud_session=[A-Za-z0-9_-]{43};/)
    assert.match(setCookie, /HttpOnly/)
    assert.match(setCookie, /SameSite=Strict/)
    assert.match(setCookie, /Secure/)
    assert.match(setCookie, /Max-Age=43200/)
    const cookie = setCookie.split(';', 1)[0]

    const home = await get('/', cookie)
    assert.equal(home.status, 302)
    assert.equal(home.headers.get('location'), '/home/')
    const page = await get('/home/', cookie)
    assert.equal(page.status, 200)
    const content = await page.text()
    assert.match(content, /StreamCloud/)
    assert.match(page.headers.get('cache-control'), /no-store/)
    assert.match(page.headers.get('content-security-policy'), /script-src 'self';/)
    assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/)
    assert.equal(page.headers.get('referrer-policy'), 'same-origin')
    assert.equal(page.headers.get('x-frame-options'), 'DENY')
    assert.equal((await get('/images/streamcloud.svg', cookie)).status, 200)

    const css = content.match(/href="(\/_next\/static\/[^"]+\.css)"/)?.[1]
    assert.ok(css)
    const asset = await fetch(root + css, {headers:{cookie,'accept-encoding':'gzip'}})
    const tag = asset.headers.get('etag')
    assert.ok(tag)
    assert.equal(asset.headers.get('content-encoding'), 'gzip')
    assert.equal(asset.headers.get('vary'), 'Accept-Encoding')
    assert.match(asset.headers.get('cache-control'), /private, no-cache/)
    const plain = await fetch(root + css, {headers:{cookie,'accept-encoding':'gzip;q=0, identity'}})
    assert.equal(plain.headers.get('content-encoding'), null)
    assert.ok(Number(asset.headers.get('content-length')) < Number(plain.headers.get('content-length')))
    assert.equal(await asset.text(), await plain.text())
    const revalidate = () => fetch(root + css, {headers:{cookie,'if-none-match':tag}})
    assert.equal((await revalidate()).status, 304)

    const rpc = cookie => fetch(root + '/trpc/ping', {
        method:'POST',
        headers:{'Content-Type':'application/json', ...cookie && {cookie}},
        body:'null',
    })
    const deniedRpc = await rpc()
    assert.equal(deniedRpc.status, 401)
    assert.equal(deniedRpc.headers.get('www-authenticate'), null)
    const ping = await rpc(cookie)
    assert.equal(ping.status, 200)
    assert.match(ping.headers.get('cache-control'), /no-store/)
    assert.equal((await ping.json()).result.data, 'pong')

    const call = async (name, input) => {
        const response = await fetch(root + '/trpc/' + name + '?batch=1', {
            method:'POST', headers:{'Content-Type':'application/json', cookie, origin:root},
            body:JSON.stringify({0:input}),
        })
        assert.equal(response.status, 200, name)
        return (await response.json())[0].result.data
    }
    const token = {uhs:'42',token:'test-web'}
    const id = 'test-xbox'
    assert.equal(await call('smartglass_wake_console', {token,id}), 'sent')
    assert.equal(await call('smartglass_wake_console', {token,id}), 'already-on')
    const stream = {
        token:{token:'test-stream',market:'GB',language:'en-GB'},
        xCloudStreamConfig:{id,type:'home',language:'en-GB',resolution:1440,
            host:'https://uks.core.gssv-play-prodxhome.xboxlive.com'},
    }
    const {sessionPath} = await call('streaming_start_stream', stream)
    assert.equal(sessionPath, '/v5/sessions/home/test-session')
    assert.deepEqual(await call('streaming_stop_stream', {...stream,sessionPath}), {status:204})
    const cloud = await fetch(root + '/trpc/streaming_start_stream', {
        method:'POST', headers:{'Content-Type':'application/json', cookie, origin:root},
        body:JSON.stringify({...stream, xCloudStreamConfig:{...stream.xCloudStreamConfig,type:'cloud'}}),
    })
    assert.equal(cloud.status, 400)
    assert.match(await cloud.text(), /1440p is only available for Remote Play/)

    const logoutPage = await get('/logout', cookie)
    assert.equal(logoutPage.status, 200)
    assert.equal(logoutPage.headers.get('referrer-policy'), 'same-origin')
    assert.match(await logoutPage.text(), /Sign out of StreamCloud/)
    assert.equal((await fetch(root + '/logout', {
        method:'POST',
        headers:{cookie, origin:'https://other.example'},
    })).status, 403)
    const signedOut = await fetch(root + '/logout', {
        method:'POST',
        redirect:'manual',
        headers:{cookie, origin:root},
    })
    assert.equal(signedOut.status, 303)
    assert.equal(signedOut.headers.get('location'), '/login')
    assert.match(signedOut.headers.get('set-cookie'), /Max-Age=0/)
    assert.equal((await revalidate()).status, 401)
    const loggedOut = await get('/home/', cookie)
    assert.equal(loggedOut.status, 200)
    assert.match(await loggedOut.text(), /Sign in to this private StreamCloud server/)

    for (let attempt = 0; attempt < 4; attempt++) {
        assert.equal((await login(username, 'mistyped-again')).status, 401)
    }
    const rateLimited = await login(username, 'mistyped-again')
    assert.equal(rateLimited.status, 429)
    assert.match(rateLimited.headers.get('retry-after'), /^\d+$/)
})
