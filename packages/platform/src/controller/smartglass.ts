import type {WebToken} from '../types/webtoken.js'

import Http from '../lib/http.js'

const management = 'https://xccs.xboxlive.com'
export type InstalledTitle = {
    name: string
    kind: 'game' | 'app' | 'addon'
    titleId?: string
    drive?: string
    bytes?: number
    lastActive?: number
}

function installedTitles(rows: unknown): InstalledTitle[] {
    if (!Array.isArray(rows)) throw Error('Invalid Xbox library')
    const seen = new Set<string>()
    const result: InstalledTitle[] = []
    for (const row of rows.slice(0, 10000)) {
        if (typeof row?.name !== 'string' || !row.name.trim()) continue
        const type = typeof row.contentType === 'string' ? row.contentType.toLowerCase() : ''
        const kind = type === 'dlc' ? 'addon' : type === 'game' ? 'game' : type === 'app' ? 'app'
            : typeof row.isGame === 'boolean' ? row.isGame ? 'game' : 'app' : undefined
        if (!kind) continue
        const drive = typeof row.storageDeviceId === 'string' ? row.storageDeviceId.slice(0, 256) : undefined
        if (typeof row.instanceId === 'string' && row.instanceId) {
            const key = JSON.stringify([drive, row.instanceId])
            if (seen.has(key)) continue
            seen.add(key)
        }
        const time = typeof row.lastActiveTime === 'string' ? Date.parse(row.lastActiveTime) : NaN
        const titleId = typeof row.titleId === 'number' || typeof row.titleId === 'string' ? String(row.titleId) : ''
        result.push({
            name: row.name.trim().slice(0, 256), kind, drive,
            titleId: /^[1-9]\d{0,9}$/.test(titleId) ? titleId : undefined,
            bytes: Number.isSafeInteger(row.sizeInBytes) && row.sizeInBytes >= 0 ? row.sizeInBytes : undefined,
            lastActive: Number.isFinite(time) && time > 0 ? time : undefined,
        })
    }
    return result
}
const deadline = (signal?: AbortSignal) => {
    const timeout = AbortSignal.timeout(15000)
    return signal ? AbortSignal.any([signal, timeout]) : timeout
}

export default class SmartglassController {
    private readonly pendingPower = new Set<string>()

    constructor(private readonly request: typeof fetch = (input, init) => fetch(input, init)) {}

    private headers({uhs, token}: WebToken) {
        if (!uhs || !token) throw Error('Xbox sign-in is required')
        return {
            'Accept-Language': 'en-US', Accept: 'application/json', 'Content-Type': 'application/json',
            'x-xbl-contract-version': '4', skillplatform: 'RemoteManagement', Authorization: 'XBL3.0 x=' + uhs + ';' + token,
        }
    }

    async getConsolesList(token: WebToken, signal?: AbortSignal) {
        const response = await this.request(management + '/lists/devices?queryCurrentDevice=false&includeStorageDevices=true', {
            headers: this.headers(token), redirect: 'error', cache: 'no-store', signal: deadline(signal),
        })
        if (!response.ok) {
            await response.body?.cancel().catch(() => {})
            throw Error('Xbox console list request failed (HTTP ' + response.status + ')')
        }
        return {data: response.status === 204 ? {} : await response.json() as {result?: unknown}}
    }

    async getInstalledApps(token: WebToken, id: string, signal?: AbortSignal) {
        try {
            if (!/^[A-Za-z0-9._:-]{1,128}$/.test(id)) throw Error('Invalid console')
            const devices = await this.getConsolesList(token, signal)
            const list = devices.data.result
            if (!Array.isArray(list) || !list.some(item => item?.id === id && item.remoteManagementEnabled === true)) {
                throw Error('Console unavailable')
            }
            const path = '/lists/installedApps?' + new URLSearchParams({deviceId: id})
            const {data} = await new Http(this.request).getRequest('xccs.xboxlive.com', path, this.headers(token), 'GET', signal)
            return installedTitles(data?.result)
        } catch {
            signal?.throwIfAborted()
            throw Error('Xbox installed games and apps are unavailable')
        }
    }

    wakeConsole(token: WebToken, id: string, signal?: AbortSignal, isCurrent?: () => boolean) {
        return this.power(token, id, 'WakeUp', 'already-on', signal, isCurrent)
    }

    powerOffConsole(token: WebToken, id: string, signal?: AbortSignal) {
        return this.power(token, id, 'TurnOff', 'already-off', signal)
    }

    private async power<Unchanged extends 'already-on' | 'already-off'>(
        token: WebToken, id: string, command: 'WakeUp' | 'TurnOff', unchanged: Unchanged,
        signal?: AbortSignal, isCurrent?: () => boolean,
    ): Promise<'sent' | 'unavailable' | Unchanged> {
        if (!/^[A-Za-z0-9._:-]{1,128}$/.test(id)) throw Error('Invalid Xbox console')
        const key = token.uhs + ':' + id
        if (this.pendingPower.has(key)) throw Error('Xbox power request already pending')
        this.pendingPower.add(key)
        try {
            const {data} = await this.getConsolesList(token, signal)
            if (isCurrent && !isCurrent()) throw Error('The Xbox account changed')
            if (!Array.isArray(data?.result)) throw Error('Xbox console list is unavailable')
            const target = data.result.find(console => console?.id === id)
            if (target?.remoteManagementEnabled !== true) return 'unavailable'
            const state = typeof target.powerState === 'string' ? target.powerState.trim().toLowerCase() : ''
            if (command === 'WakeUp' && state === 'on') return unchanged
            if (command === 'TurnOff' && (state === 'off' || state === 'connectedstandby')) return unchanged
            if (command === 'TurnOff' && state !== 'on') return 'unavailable'

            const response = await this.request(management + '/commands', {
                method: 'POST', redirect: 'error', cache: 'no-store', signal: deadline(signal),
                headers: this.headers(token),
                body: JSON.stringify({
                    destination: 'Xbox', type: 'Power', command, sessionId: crypto.randomUUID(),
                    sourceId: 'com.microsoft.smartglass', parameters: [], linkedXboxId: id,
                }),
            })
            await response.body?.cancel().catch(() => {})
            if (!response.ok) throw Error('Xbox power request failed (HTTP ' + response.status + ')')
            return 'sent'
        } finally {
            this.pendingPower.delete(key)
        }
    }
}
