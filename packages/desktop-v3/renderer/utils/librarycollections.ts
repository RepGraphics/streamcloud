import type {CloudTitle} from './cloudlibrary'
import type {LibraryCollections} from '../../shared/librarycollections'

export type LibraryView='all'|'favorites'|'recent'|'cloud'|'added'

export function cloudHistoryIds(response:unknown) {
    const rows=(response as {data?:{results?:unknown}}|null)?.data?.results
    if(!Array.isArray(rows))throw Error('Xbox cloud history unavailable')
    const ids=new Set<string>()
    for(const row of rows.slice(0,25)) {
        if(typeof row?.titleId==='string' && row.titleId.trim() && row.titleId.length<=160)ids.add(row.titleId)
    }
    return [...ids]
}

export function recentlyAddedIds(response:unknown) {
    const rows=(response as {data?:unknown}|null)?.data
    if(!Array.isArray(rows) || !rows[0]?.siglId)throw Error('Game Pass additions unavailable')
    const ids=new Set<string>()
    for(const row of rows.slice(1,501)) {
        if(typeof row?.id==='string' && /^[A-Z0-9]{12}$/i.test(row.id))ids.add(row.id.toUpperCase())
    }
    return [...ids]
}

type Feeds={cloud?:string[];added?:string[]}
// Collections contain identifiers only. Always intersect with the current
// catalog and its search/entitlement filters before rendering or launching.
export function libraryView(titles:CloudTitle[],collections:LibraryCollections,view:LibraryView,feeds:Feeds={}):CloudTitle[]{
    if(view==='favorites'){
        const ids=new Set(collections.favorites)
        return titles.filter(title=>ids.has(title.id))
    }
    if(view==='recent'||view==='cloud'){
        const byId=new Map(titles.map(title=>[title.id,title]))
        const ids=view==='recent'?collections.recent:feeds.cloud??[]
        return ids.flatMap(id=>{const title=byId.get(id);return title?[title]:[]})
    }
    if(view==='added'){
        const rank=new Map(feeds.added?.map((id,index)=>[id,index]))
        return titles.filter(title=>rank.has(title.productId)).sort((a,b)=>rank.get(a.productId)!-rank.get(b.productId)!)
    }
    return titles
}

export function homeHighlights(titles:CloudTitle[],collections:LibraryCollections,feeds:Feeds) {
    const playable=titles.filter(title=>title.entitled)
    const cloud=libraryView(playable,collections,'cloud',feeds)
    const opened=libraryView(playable,collections,'recent')
    const played=new Set(cloud.map(game=>game.id))
    const quick=[...cloud,...opened.filter(game=>!played.has(game.id))].slice(0,10)
    const added=libraryView(playable,collections,'added',feeds)
    const featured=added.length ? added : playable.filter(game=>game.hero && !quick.some(item=>item.id===game.id))
    return {quick,played,featured:featured.slice(0,8),isNew:added.length>0}
}
