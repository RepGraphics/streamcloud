import type {RouterOutputs} from './trpc'
import type {CloudTitle} from './cloudlibrary'

type InstalledTitle = RouterOutputs['smartglass_installed_apps'][number]

export type LibraryGame = {
    key:string
    name:string
    productId?:string
    installed?:InstalledTitle
    owned:boolean
    pass:boolean
    art?:string
    pcOnly?:boolean
}

export function ownedProducts(response:unknown) {
    const results = (response as {data?:{results?:unknown}})?.data?.results
    if (!Array.isArray(results)) throw Error('Xbox library unavailable')
    const owned = new Map<string,string>()
    for (const row of results) {
        const details = row?.details
        if (typeof details?.productId !== 'string' || !/^[a-z0-9]{12}$/i.test(details.productId)) continue
        // programs lists possible ways to play. Only userPrograms refers to this account.
        const byog = details.hasEntitlement === true && Array.isArray(details.userPrograms)
            && details.userPrograms.some((name:unknown)=>typeof name==='string' && name.toUpperCase()==='BYOG')
        if (details.isOwned !== true && !byog) continue
        const product = details.productId.toUpperCase()
        const label = [details.title,row.title,row.titleId].find(value=>typeof value==='string' && value.trim())
        owned.set(product,label?.trim().slice(0,160) || product)
    }
    return owned
}

export function libraryGames(installed:InstalledTitle[], owned:Map<string,string>, pass:Set<string>, metadata:Map<string,CloudTitle>) {
    const games:LibraryGame[] = []
    const onConsole = new Set<string>()
    for (const [index,copy] of installed.entries()) {
        if (copy.kind!=='game') continue
        const product = copy.productId
        if (product) onConsole.add(product)
        const art = product ? metadata.get(product) : undefined
        games.push({
            key:copy.gameKey || 'copy-'+index, installed:copy, name:copy.name, productId:product,
            owned:!!product && owned.has(product), pass:!!product && pass.has(product), art:art?.tile ?? art?.cover,
        })
    }
    for (const product of new Set([...owned.keys(),...pass])) {
        if (onConsole.has(product)) continue
        const details = metadata.get(product)
        const name = details?.name || owned.get(product)
        if (!name || name===product) continue
        const pcOnly=details?.platforms?.includes('PC') && !details.platforms.some(platform=>platform.startsWith('Xbox'))
        games.push({key:product,name,productId:product,owned:owned.has(product),pass:pass.has(product),art:details?.tile ?? details?.cover,pcOnly})
    }
    return games
}

export const gameFilters = {all:'All games',installed:'Installed',owned:'Owned',pass:'Game Pass',available:'Not installed'}
export type GameFilter = keyof typeof gameFilters
export function filterGames(games:LibraryGame[],filter:GameFilter,query:string,order:string) {
    const search = query.trim().toLocaleLowerCase()
    return games.filter(game=>(filter==='all' || (filter==='available' ? !game.installed && !game.pcOnly : game[filter]))
        && game.name.toLocaleLowerCase().includes(search)).sort((a,b)=>{
        const name = a.name.localeCompare(b.name)
        if (order==='size') return (b.installed?.bytes ?? -1)-(a.installed?.bytes ?? -1) || name
        if (order==='recent') return (b.installed?.lastActive ?? 0)-(a.installed?.lastActive ?? 0) || name
        return order==='installed' ? Number(!!b.installed)-Number(!!a.installed) || name : name
    })
}
