import type {RouterOutputs} from './trpc'
import type {CloudTitle} from './cloudlibrary'
import type {XboxTitle} from '../contexts/useXboxTitleHistory'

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
    title?:XboxTitle
    details?:CloudTitle
}

export function playtimeLabel(minutes:number) {
    const hours=Math.floor(minutes/60)
    const remainder=minutes%60
    return hours ? hours.toLocaleString()+'h'+(remainder ? ' '+remainder+'m' : '') : remainder+'m'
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

export function libraryGames(installed:InstalledTitle[], owned:Map<string,string>, pass:Set<string>, metadata:Map<string,CloudTitle>, history:XboxTitle[]=[]) {
    const games:LibraryGame[] = []
    const titles=new Map<string,XboxTitle>()
    for (const row of history) {
        const known=titles.get(row.titleId)
        if (!known || (row.played?.at ?? 0)>(known.played?.at ?? 0)) titles.set(row.titleId,row)
    }
    const onConsole = new Set<string>()
    for (const [index,copy] of installed.entries()) {
        if (copy.kind!=='game') continue
        const product = copy.productId
        if (product) onConsole.add(product)
        const art = product ? metadata.get(product) : undefined
        games.push({
            key:copy.gameKey || 'copy-'+index, installed:copy, name:copy.name, productId:product,
            title:titles.get(copy.titleId ?? art?.xboxTitleId ?? ''), details:art,
            owned:!!product && owned.has(product), pass:!!product && pass.has(product), art:art?.tile ?? art?.cover,
        })
    }
    for (const product of new Set([...owned.keys(),...pass])) {
        if (onConsole.has(product)) continue
        const details = metadata.get(product)
        const name = details?.name || owned.get(product)
        if (!name || name===product) continue
        const pcOnly=details?.platforms?.includes('PC') && !details.platforms.some(platform=>platform.startsWith('Xbox'))
        games.push({key:product,name,productId:product,owned:owned.has(product),pass:pass.has(product),art:details?.tile ?? details?.cover,
            pcOnly,details,title:titles.get(details?.xboxTitleId ?? '')})
    }
    return games
}

export const gameFilters = {all:'All games',installed:'Installed',owned:'Owned',pass:'Game Pass',available:'Not installed'}
export type GameFilter = keyof typeof gameFilters
export const libraryFilters={all:'All titles',added:'Recently added to Game Pass',played:'Played',started:'In progress',complete:'Completed',console:'Xbox console',pc:'PC only'}
export type LibraryFilter=keyof typeof libraryFilters

function matchesLibraryFilter(game:LibraryGame,filter:LibraryFilter,added?:ReadonlySet<string>) {
    const progress=game.title?.progress
    switch (filter) {
        case 'added': return game.pass && game.productId && added?.has(game.productId)
        case 'played': return Boolean(game.title?.played)
        case 'started': return progress && progress.currentAchievements>0 && progress.currentAchievements<progress.totalAchievements
        case 'complete': return progress && progress.currentAchievements===progress.totalAchievements
        case 'console': return Boolean(game.installed || game.pass || game.details?.platforms?.some(value=>value.startsWith('Xbox')))
        case 'pc': return game.pcOnly
        default: return true
    }
}
export function filterGames(games:LibraryGame[],filter:GameFilter,query:string,order:string,extra:LibraryFilter='all',added?:ReadonlySet<string>) {
    const search = query.trim().toLocaleLowerCase()
    return games.filter(game=>(filter==='all' || (filter==='available' ? !game.installed && !game.pcOnly : game[filter]))
        && matchesLibraryFilter(game,extra,added) && game.name.toLocaleLowerCase().includes(search)).sort((a,b)=>{
        const name = a.name.localeCompare(b.name)
        if (order==='size') return (b.installed?.bytes ?? -1)-(a.installed?.bytes ?? -1) || name
        if (order==='recent') return (b.installed?.lastActive ?? 0)-(a.installed?.lastActive ?? 0) || name
        if (order==='played') return (b.title?.played?.at ?? 0)-(a.title?.played?.at ?? 0) || name
        return order==='installed' ? Number(!!b.installed)-Number(!!a.installed) || name : name
    })
}
