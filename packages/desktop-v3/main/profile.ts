import {existsSync} from 'node:fs'
import {dirname, join} from 'node:path'

// The previous Electron package name was also the profile directory name.
// Use one complete profile so the encryption state stays with the account store.
export function desktopProfile(current: string, development: boolean, explicit: boolean) {
    if (explicit) return current
    const suffix = development ? ' (development)' : ''
    const profile = current + suffix
    const previous = join(dirname(current), 'greenlight-desktop-v3' + suffix)
    const hasProfile = (directory: string) => ['v3-preferences.json', 'v3-accounts.json']
        .some(file => existsSync(join(directory, file)))
    return !hasProfile(profile) && hasProfile(previous) ? previous : profile
}
