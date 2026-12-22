const {build} = require('esbuild')
const {copyFileSync, readdirSync, readFileSync, writeFileSync} = require('node:fs')
const {resolve, sep} = require('node:path')
const {createHash} = require('node:crypto')
const {gzipSync} = require('node:zlib')
const {copyWebExport} = require('./copy-web.cjs')

// Only build-time code and styles are cacheable. Keep HTML, login and RPC
// responses out of the cache, and never compress user input alongside secrets.
function prepareAssets(root) {
    const assets = {}
    for (const file of readdirSync(root, {recursive:true})) {
        const pathname = '/' + file.split(sep).join('/')
        if (!/^\/_next\/static\/.+\.(?:js|css)$/.test(pathname)) continue
        const source = readFileSync(resolve(root, file))
        const tag = createHash('sha256').update(source).digest('base64url')
        const zipped = source.length >= 1024 ? gzipSync(source) : null
        const gzip = Boolean(zipped && zipped.length < source.length)
        if (gzip) writeFileSync(resolve(root, file + '.gz'), zipped)
        assets[pathname] = {tag, gzip}
    }
    return assets
}

async function main() {
    const output = resolve(__dirname, '../dist/self-host')
    copyWebExport(resolve(__dirname, '../public'), resolve(output, 'public'))
    await build({
        entryPoints: [resolve(__dirname, 'self-host.ts')],
        outfile: resolve(output, 'server.cjs'),
        bundle: true,
        platform: 'node',
        target: 'node24',
        define: {__STATIC_ASSETS__: JSON.stringify(prepareAssets(resolve(output, 'public')))},
        logLevel: 'info',
    })
    copyFileSync(resolve(__dirname, '../SELF-HOSTING.md'), resolve(output, 'README.md'))
    copyFileSync(resolve(__dirname, '../../../LICENSE'), resolve(output, 'LICENSE'))
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
