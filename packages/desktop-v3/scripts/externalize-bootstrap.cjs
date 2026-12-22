const {createHash} = require('node:crypto')
const {readdirSync, readFileSync, writeFileSync} = require('node:fs')
const {join} = require('node:path')

// Next's Pages Router now seeds the Turbopack queue inline. Preserve execution
// order and the strict script-src policy by serving this data as a local chunk.
const prefix = '(globalThis["TURBOPACK"] || (globalThis["TURBOPACK"] = [])).push('

function externalizeBootstrap(root) {
    for (const page of readdirSync(root, {recursive: true}).filter(name => name.endsWith('.html'))) {
        const path = join(root, page)
        const html = readFileSync(path, 'utf8')
        const output = html.replace(/<script>([\s\S]*?)<\/script>/g, (_, script) => {
            // Only accept generated queue data. Never promote arbitrary inline
            // JavaScript or the inert __NEXT_DATA__ JSON to executable code.
            for (const line of script.split('\n')) {
                if (!line.startsWith(prefix) || !line.endsWith(');')) throw Error('Unexpected inline script in ' + page)
                const data = JSON.parse(line.slice(prefix.length, -2))
                if (!Array.isArray(data.otherChunks) || !Array.isArray(data.runtimeModuleIds)) {
                    throw Error('Unexpected Turbopack bootstrap in ' + page)
                }
            }
            const hash = createHash('sha256').update(script).digest('hex').slice(0, 24)
            const asset = '_next/static/chunks/bootstrap-' + hash + '.js'
            writeFileSync(join(root, asset), script)
            return '<script defer src="/' + asset + '"></script>'
        })
        if (html !== output) writeFileSync(path, output)
    }
}

module.exports = {externalizeBootstrap}
