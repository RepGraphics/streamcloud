const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const {join} = require('node:path')
const {tmpdir} = require('node:os')
const {externalizeBootstrap} = require('./externalize-bootstrap.cjs')

test('V3 exports load the route queue before deferred chunks and keep page data inert', t => {
    const root = fs.mkdtempSync(join(tmpdir(), 'v3-export-'))
    t.after(() => fs.rmSync(root, {recursive: true, force: true}))
    fs.mkdirSync(join(root, '_next/static/chunks'), {recursive: true})
    const page = join(root, 'index.html')
    const push = '(globalThis["TURBOPACK"] || (globalThis["TURBOPACK"] = [])).push({"otherChunks":[],"runtimeModuleIds":[1]});'
    const queue = push + '\n' + push
    const rest = '<script src="/bundle.js" defer></script><script id="__NEXT_DATA__" type="application/json">{}</script>'
    fs.writeFileSync(page, '<script>' + queue + '</script>' + rest)
    externalizeBootstrap(root)
    const html = fs.readFileSync(page, 'utf8')
    const [tag, asset] = html.match(/^<script defer src="(\/_next\/static\/chunks\/bootstrap-[a-f0-9]+\.js)"><\/script>/)
    assert.equal(html, tag + rest)
    assert.equal(fs.readFileSync(join(root, asset), 'utf8'), queue)
    fs.writeFileSync(page, '<script>unexpected()</script>')
    assert.throws(() => externalizeBootstrap(root), /Unexpected inline script/)
})
