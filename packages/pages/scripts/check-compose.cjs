// CI uses a temporary site password. Run the proxy check from a second container.
const assert = require('node:assert/strict')
const {request} = require('node:http')

const local = process.argv.includes('--local')
const hostname = local ? '127.0.0.1' : 'streamcloud'
const origin = local ? 'http://127.0.0.1:8787' : 'https://streamcloud.example.test'

function post(path, headers, body) {
    return new Promise((resolve, reject) => {
        const req = request({
            hostname, port:8787, path, method:'POST',
            headers:{host:new URL(origin).host, origin, ...headers},
        }, res => {
            let data = ''
            res.setEncoding('utf8')
            res.on('data', chunk => { data += chunk })
            res.on('end', () => resolve({status:res.statusCode, headers:res.headers, data}))
            res.on('error', reject)
        })
        req.on('error', reject)
        req.setTimeout(5000, () => req.destroy(new Error('Timed out contacting StreamCloud')))
        req.end(body)
    })
}

async function check() {
    const {STREAMCLOUD_USERNAME: username, STREAMCLOUD_PASSWORD: password} = process.env
    assert.ok(username && password)
    const rpc = cookie => post('/trpc/ping', {'content-type':'application/json', cookie}, 'null')
    assert.equal((await rpc('')).status, 401)
    const login = await post('/login', {'content-type':'application/x-www-form-urlencoded'},
        new URLSearchParams({username, password}).toString())
    assert.equal(login.status, 303)
    const cookie = login.headers['set-cookie'][0]
    assert.equal(cookie.includes('; Secure'), !local)
    const result = await rpc(cookie.split(';')[0])
    assert.equal(result.status, 200)
    assert.equal(JSON.parse(result.data).result.data, 'pong')
    console.log((local ? 'Loopback' : 'Proxy network') + ' login, cookie and RPC checks passed')
}

check().catch(error => { console.error(error); process.exitCode = 1 })
