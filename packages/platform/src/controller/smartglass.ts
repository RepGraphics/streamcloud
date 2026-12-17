import type {WebToken} from '../types/webtoken.js'

const management = 'https://xccs.xboxlive.com'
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
