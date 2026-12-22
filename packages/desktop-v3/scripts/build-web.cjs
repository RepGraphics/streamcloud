const { spawnSync } = require('node:child_process')
const path = require('node:path')
const target = process.argv[2] === 'android' ? 'android' : 'web'
const result = spawnSync(process.execPath, [require.resolve('next/dist/bin/next'), 'build'], {
    cwd: path.resolve(__dirname, '../renderer'),
    env: {...process.env, BUILD_TARGET: target, NEXT_PUBLIC_BUILD_TARGET: target},
    stdio: 'inherit',
})
if (result.error) throw result.error
if (result.status !== 0) process.exit(result.status ?? 1)
require('./externalize-bootstrap.cjs').externalizeBootstrap(path.resolve(__dirname, '..', target + '-out'))
