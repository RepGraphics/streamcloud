export interface ConsoleSummary {
    id:string
    name:string
    powerState:string
    remoteManagementEnabled:boolean|null
    consoleStreamingEnabled:boolean|null
    drives?: ConsoleDrive[]
}
export type ConsoleDrive = {id: string; name: string; total: number; free: number; primary: boolean}

// Name all linked devices before filtering or sorting so the selector, cards
// and confirmations agree even when two consoles share a display name.
export function namedConsoles(items:ConsoleSummary[], appearances:ReadonlyMap<string,{name?:string}>) {
    const named=items.map(item=>({...item,originalName:item.name,name:appearances.get(item.id)?.name || item.name}))
    return named.map(item=>{
        const same=named.filter(other=>other.name===item.name).map(other=>other.id).sort()
        return same.length<2 ? item : {...item,name:item.name+' · '+(same.indexOf(item.id)+1)}
    })
}

export function driveKey(id?:string) {
    return id?.replace(/^\{(.+)\}$/,'$1').toLowerCase()
}

export function driveLabel(device:ConsoleSummary, id?:string) {
    if (!id) return 'Drive not reported'
    return device.drives?.find(item=>driveKey(item.id)===driveKey(id))?.name ?? 'Drive …'+id.slice(-6)
}

function consoleDrives(value: unknown) {
    const drives: ConsoleDrive[] = []
    if (!Array.isArray(value)) return drives
    for (const item of value.slice(0, 32)) {
        const id = item?.storageDeviceId
        if (typeof id !== 'string' || !id.trim() || id.length > 256 || drives.some(drive => drive.id === id)) continue
        const total = item.totalSpaceBytes
        const free = item.freeSpaceBytes
        if (!Number.isSafeInteger(total) || !Number.isSafeInteger(free) || total <= 0 || free < 0 || free > total) continue
        const label = typeof item.storageDeviceName === 'string' ? item.storageDeviceName.trim().slice(0, 100) : ''
        drives.push({id, name: label || 'Storage ' + (drives.length + 1), total, free, primary: item.isDefault === true})
    }
    return drives.sort((a,b) => Number(b.primary) - Number(a.primary))
}

export function combinedStorage(drives?:ConsoleDrive[]) {
    if (!drives?.length) return
    const total = drives.reduce((sum,drive)=>sum+drive.total,0)
    const free = drives.reduce((sum,drive)=>sum+drive.free,0)
    if (!Number.isSafeInteger(total)) return
    return {name:drives.length===1 ? drives[0].name : 'All storage · '+drives.length+' drives',total,free}
}

export function storageSize(bytes: number) {
    const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
    let index = 0
    while (bytes >= 1000 && index < units.length - 1) { bytes /= 1000; index++ }
    return bytes.toLocaleString(undefined, {maximumFractionDigits: 1}) + ' ' + units[index]
}
export function normalizeConsoles(response:unknown):ConsoleSummary[]{
    const envelope=response as {data?:{result?:unknown}}|null
    if(!Array.isArray(envelope?.data?.result))throw Error('Console list unavailable')
    const consoles:ConsoleSummary[]=[]
    const ids=new Set<string>()
    for(const item of envelope.data.result){
        if(!item||typeof item!=='object'||typeof item.id!=='string'||!item.id.trim()||item.id.length>128||ids.has(item.id))continue
        ids.add(item.id)
        const drives = consoleDrives(item.storageDevices)
        consoles.push({
            id:item.id,
            ...(drives.length ? {drives} : {}),
            name:typeof item.name==='string'&&item.name.trim()?item.name.slice(0,128):'Xbox console',
            powerState:typeof item.powerState==='string'&&item.powerState.trim()?item.powerState.slice(0,64):'Unknown',
            remoteManagementEnabled:typeof item.remoteManagementEnabled==='boolean'?item.remoteManagementEnabled:null,
            consoleStreamingEnabled:typeof item.consoleStreamingEnabled==='boolean'?item.consoleStreamingEnabled:null,
        })
    }
    return consoles
}
export function consoleReady(item:ConsoleSummary){
    return item.consoleStreamingEnabled===true
}
export function searchConsoles<T extends ConsoleSummary & {originalName?: string}>(items:T[],query:string,pinned?:ReadonlySet<string>){
    const search=query.trim().toLowerCase()
    return items.filter(item=>item.name.toLowerCase().includes(search)||item.originalName?.toLowerCase().includes(search))
        .sort((a,b)=>Number(pinned?.has(b.id)===true)-Number(pinned?.has(a.id)===true)
            ||Number(consoleReady(b))-Number(consoleReady(a))||a.name.localeCompare(b.name))
}
