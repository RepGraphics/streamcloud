import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, mkdirSync, rmSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {desktopProfile} from '../../../desktop-v3/main/profile'

test('the StreamCloud rename keeps existing profiles isolated and respects explicit directories', t => {
    const root = mkdtempSync(join(tmpdir(), 'streamcloud-upgrade-'))
    t.after(() => rmSync(root, {recursive: true, force: true}))
    const current = join(root, 'streamcloud-desktop-v3')
    const previous = join(root, 'greenlight-desktop-v3')
    const dev = ' (development)'
    mkdirSync(previous)
    assert.equal(desktopProfile(current, false, false), current)
    writeFileSync(join(previous, 'v3-accounts.json'), '{}')
    assert.equal(desktopProfile(current, false, false), previous)
    assert.equal(desktopProfile(current, false, true), current)
    assert.equal(desktopProfile(current, true, false), current + dev)
    mkdirSync(previous + dev)
    writeFileSync(join(previous + dev, 'v3-preferences.json'), '{}')
    assert.equal(desktopProfile(current, true, false), previous + dev)
    assert.equal(desktopProfile(current, true, true), current)
    mkdirSync(current)
    writeFileSync(join(current, 'v3-preferences.json'), '{}')
    assert.equal(desktopProfile(current, false, false), current)
})
