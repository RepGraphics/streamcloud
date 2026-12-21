// Preloaded only in the self-host test process. Never contact an Xbox.
const assert = require('node:assert/strict')
let awake = false
const sessionPath = '/v5/sessions/home/test-session'
globalThis.fetch = async (url, init) => {
    const request = new Request(url, init)
    const {origin, pathname} = new URL(request.url)
    if (origin === 'https://xccs.xboxlive.com') {
        assert.equal(request.headers.get('authorization'), 'XBL3.0 x=42;test-web')
        if (pathname === '/lists/devices' && request.method === 'GET') {
            return Response.json({result:[{
                id:'test-xbox', powerState:awake ? 'On' : 'ConnectedStandby', remoteManagementEnabled:true,
            }]})
        }
        assert.equal(pathname, '/commands')
        assert.equal(request.method, 'POST')
        const body = await request.json()
        assert.equal(body.linkedXboxId, 'test-xbox')
        assert.equal(body.command, 'WakeUp')
        assert.equal(awake, false)
        awake = true
        return new Response(null, {status:202})
    }
    assert.equal(origin, 'https://uks.core.gssv-play-prodxhome.xboxlive.com')
    assert.equal(request.headers.get('authorization'), 'Bearer test-stream')
    assert.equal(awake, true)
    if (request.method === 'POST' && pathname === '/v5/sessions/home/play') {
        assert.equal((await request.json()).serverId, 'test-xbox')
        return Response.json({sessionPath}, {status:202})
    }
    assert.equal(request.method, 'DELETE')
    assert.equal(pathname, sessionPath)
    return new Response(null, {status:204})
}
