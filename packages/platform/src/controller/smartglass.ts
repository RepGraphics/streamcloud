import type {WebToken} from '../types/webtoken.js'

import Http from '../lib/http.js'

const management = 'https://xccs.xboxlive.com'
export type InstalledTitle = {
    name: string
    kind: 'game' | 'app' | 'addon'
    titleId?: string
    productId?: string
    drive?: string
    bytes?: number
    lastActive?: number
    gameKey?: string
    launchable?: boolean
}

export type GameAction = {action:'install'; productId:string} | {action:'launch'|'uninstall'; gameKey:string}
type GamePackage = {instanceId:string; productId?:string}
const product = /^[A-Z0-9]{12}$/
const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Newer installedApps responses split the instance into its two components.
// Format verified against OpenXbox/xbox-webapi-python's smartglass_installed_apps.json.
function packageInstance(row:{instanceId?:unknown;storageDeviceId?:unknown;uniqueId?:unknown}) {
    if (row.instanceId != null && row.instanceId !== '') return row.instanceId
    const {storageDeviceId,uniqueId}=row
    if (typeof storageDeviceId !== 'string' || typeof uniqueId !== 'string') return
    const drive=storageDeviceId.replace(/^\{(.+)\}$/,'$1')
    if (!guid.test(drive) || !guid.test(uniqueId) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(uniqueId)) return
    return '{'+drive+'}#'+uniqueId
}

// Never accept raw package identifiers from a renderer. Resolve the selected
// copy again against the console's current inventory immediately before use.
async function packageKey(id:string, row:GamePackage, drive:string | undefined, name:string) {
    const input = JSON.stringify([id, row.instanceId, row.productId, drive, name])
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2,'0')).join('')
}

async function installedTitles(id:string, rows: unknown) {
    if (!Array.isArray(rows)) throw Error('Invalid Xbox library')
    const packages = new Map<string,GamePackage>()
    const drives = new Map<string,Set<string>>()
    const products = new Set<string>()
    const seen = new Set<string>()
    const result: InstalledTitle[] = []
    for (const row of rows.slice(0, 10000)) {
        if (typeof row?.name !== 'string' || !row.name.trim()) continue
        const type = typeof row.contentType === 'string' ? row.contentType.toLowerCase() : ''
        const kind = type === 'dlc' ? 'addon' : type === 'game' ? 'game' : type === 'app' ? 'app'
            : typeof row.isGame === 'boolean' ? row.isGame ? 'game' : 'app' : undefined
        if (!kind) continue
        const drive = typeof row.storageDeviceId === 'string' ? row.storageDeviceId.trim().slice(0, 256) || undefined : undefined
        const instanceId = packageInstance(row)
        if (typeof instanceId === 'string' && instanceId) {
            const locations = drives.get(instanceId) ?? new Set<string>()
            locations.add(drive ?? '')
            drives.set(instanceId, locations)
            const key = JSON.stringify([drive, instanceId])
            if (seen.has(key)) continue
            seen.add(key)
        }
        const time = typeof row.lastActiveTime === 'string' ? Date.parse(row.lastActiveTime) : NaN
        const titleId = typeof row.titleId === 'number' || typeof row.titleId === 'string' ? String(row.titleId) : ''
        const productId = typeof row.oneStoreProductId === 'string' ? row.oneStoreProductId.trim().toUpperCase() : ''
        if (product.test(productId)) products.add(productId)
        const title: InstalledTitle = {
            name: row.name.trim().slice(0, 256), kind, drive,
            ...(product.test(productId) ? {productId} : {}),
            titleId: /^[1-9]\d{0,9}$/.test(titleId) ? titleId : undefined,
            bytes: Number.isSafeInteger(row.sizeInBytes) && row.sizeInBytes >= 0 ? row.sizeInBytes : undefined,
            lastActive: Number.isFinite(time) && time > 0 ? time : undefined,
        }
        // Xbox can omit the drive list or use a different ID format for external
        // drives. The command itself addresses exactly one package instance.
        if (kind === 'game' && typeof instanceId === 'string' && /^[A-Za-z0-9._:{}#!+@~-]{1,256}$/.test(instanceId)) {
            const entry = {instanceId, productId:title.productId}
            title.gameKey = await packageKey(id,entry,drive,title.name)
            title.launchable = Boolean(entry.productId)
            packages.set(title.gameKey, entry)
        }
        result.push(title)
    }
    for (const title of result) {
        if (!title.gameKey) continue
        const entry = packages.get(title.gameKey)!
        if (drives.get(entry.instanceId)!.size > 1) {
            packages.delete(title.gameKey)
            delete title.gameKey
            delete title.launchable
        }
    }
    return {titles:result, packages, products}
}
const deadline = (signal?: AbortSignal) => {
    const timeout = AbortSignal.timeout(15000)
    return signal ? AbortSignal.any([signal, timeout]) : timeout
}

export default class SmartglassController {
    private readonly pendingCommands = new Set<string>()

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

    private async inventory(token: WebToken, id: string, signal?: AbortSignal) {
        try {
            if (!/^[A-Za-z0-9._:-]{1,128}$/.test(id)) throw Error('Invalid console')
            const devices = await this.getConsolesList(token, signal)
            const list = devices.data.result
            const device = Array.isArray(list) && list.find(item => item?.id === id && item.remoteManagementEnabled === true)
            if (!device) throw Error('Console unavailable')
            const path = '/lists/installedApps?' + new URLSearchParams({deviceId: id})
            const {data} = await new Http(this.request).getRequest('xccs.xboxlive.com', path, this.headers(token), 'GET', signal)
            if (data?.status?.errorCode && data.status.errorCode !== 'OK') throw Error('Xbox inventory unavailable')
            const inventory = await installedTitles(id,data?.result)
            return {...inventory, on: String(device.powerState).trim().toLowerCase() === 'on'}
        } catch {
            signal?.throwIfAborted()
            throw Error('Xbox installed games and apps are unavailable')
        }
    }

    async getInstalledApps(token: WebToken, id: string, signal?: AbortSignal) {
        return (await this.inventory(token,id,signal)).titles
    }

    async manageGame(token:WebToken, id:string, game:GameAction, signal?:AbortSignal) {
        const key = token.uhs + ':' + id
        if (this.pendingCommands.has(key)) return 'busy' as const
        this.pendingCommands.add(key)
        try {
            const inventory = await this.inventory(token,id,signal)
            if (game.action === 'install') {
                if (!product.test(game.productId)) throw Error('Invalid Xbox product')
                if (inventory.products.has(game.productId)) return 'installed' as const
                return await this.command(token,id,'Shell','InstallPackages',[{bigCatIdList:game.productId}],signal)
            } else {
                const entry = inventory.packages.get(game.gameKey)
                if (!entry) return 'changed' as const
                if (game.action === 'launch') {
                    if (!inventory.on || !entry.productId) return 'unavailable' as const
                    return await this.command(token,id,'Shell','ActivateApplicationWithOneStoreProductId',[{oneStoreProductId:entry.productId}],signal)
                } else if (game.action === 'uninstall') {
                    return await this.command(token,id,'Shell','UninstallPackage',[{instanceId:entry.instanceId}],signal)
                } else throw Error('Invalid Xbox game action')
            }
        } catch {
            signal?.throwIfAborted()
            throw Error('Xbox game request could not be confirmed')
        } finally {
            this.pendingCommands.delete(key)
        }
    }

    private async operation(token:WebToken,id:string,opId:string,command:string,signal?:AbortSignal) {
        const timeout = AbortSignal.timeout(6000)
        const pending = signal ? AbortSignal.any([signal,timeout]) : timeout
        try {
            for (let attempt=0;attempt<3;attempt++) {
                if (attempt) await new Promise(resolve=>setTimeout(resolve,1000))
                pending.throwIfAborted()
                const {data} = await new Http(this.request).getRequest('xccs.xboxlive.com','/opStatus',{
                    ...this.headers(token),'x-xbl-contract-version':'3','x-xbl-opId':opId,'x-xbl-deviceId':id,
                },'GET',pending)
                if (!Array.isArray(data?.opStatusList)) break
                const op = data.opStatusList.find((item:any)=>item?.opId===opId && item.command===command)
                if (!op) continue
                const state = String(op.operationStatus).toLowerCase()
                // Pending operations also carry succeeded=false. Only trust terminal states.
                if (['failed','canceled','cancelled','rejected'].includes(state)) return 'rejected' as const
                if (['completed','complete','succeeded'].includes(state)) {
                    if (op.succeeded===true) return 'accepted' as const
                    if (op.succeeded===false) return 'rejected' as const
                }
            }
        } catch {
            signal?.throwIfAborted()
        }
        // A missing status is never grounds to replay a write.
        return 'sent' as const
    }

    private async command(token:WebToken, id:string, type:'Shell'|'Power', command:string,
        parameters: Record<string,string>[], signal?:AbortSignal) {
        signal?.throwIfAborted()
        const response = await this.request(management + '/commands', {
            method: 'POST', redirect: 'error', cache: 'no-store', signal: deadline(signal),
            headers: this.headers(token),
            body: JSON.stringify({
                destination: 'Xbox', type, command, sessionId: crypto.randomUUID(),
                sourceId: 'com.microsoft.smartglass', parameters, linkedXboxId: id,
            }),
        })
        if (!response.ok) {
            await response.body?.cancel().catch(() => {})
            if (type==='Shell' && [401,403].includes(response.status)) return 'denied' as const
            if (type==='Shell' && response.status>=400 && response.status<500) return 'rejected' as const
            throw Error('Xbox ' + type.toLowerCase() + ' request failed (HTTP ' + response.status + ')')
        }
        const text = await response.text()
        if (text.trim()) {
            const data = JSON.parse(text)
            if (data?.status?.errorCode && data.status.errorCode !== 'OK') {
                if (type==='Shell') return 'rejected' as const
                throw Error('Xbox rejected the command')
            }
            if (type==='Shell' && typeof data?.opId==='string' && /^[0-9a-f-]{36}$/i.test(data.opId)) {
                return this.operation(token,id,data.opId,command,signal)
            }
        }
        return 'sent' as const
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
        if (this.pendingCommands.has(key)) throw Error('Xbox power request already pending')
        this.pendingCommands.add(key)
        try {
            const {data} = await this.getConsolesList(token, signal)
            if (isCurrent && !isCurrent()) throw Error('The Xbox account changed')
            if (!Array.isArray(data?.result)) throw Error('Xbox console list is unavailable')
            const target = data.result.find(console => console?.id === id)
            if (target?.remoteManagementEnabled !== true) return 'unavailable'
            const state = typeof target.powerState === 'string' ? target.powerState.trim().toLowerCase() : ''
            if (command === 'WakeUp' && state === 'on') return unchanged
            const asleep = ['off','connectedstandby','standby','sleep'].includes(state)
            if (command === 'TurnOff' && asleep) return unchanged
            if (command === 'WakeUp' && !asleep) return 'unavailable'
            if (command === 'TurnOff' && state !== 'on') return 'unavailable'

            await this.command(token,id,'Power',command,[],signal)
            return 'sent'
        } finally {
            this.pendingCommands.delete(key)
        }
    }
}
