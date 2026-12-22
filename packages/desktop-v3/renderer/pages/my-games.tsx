import {useEffect, useMemo, useState} from 'react'
import Head from 'next/head'
import {useQuery, useQueryClient} from '@tanstack/react-query'
import {Gamepad2, LayoutGrid, List, RefreshCw, Search} from 'lucide-react'
import DashboardLayout from '../components/dashboardlayout'
import LibraryGameCard from '../components/librarygame'
import {useAuth} from '../contexts/AuthContext'
import {useStreamPreferences} from '../contexts/StreamPreferencesContext'
import useXboxProfile from '../contexts/useXboxProfile'
import useXboxTitleHistory from '../contexts/useXboxTitleHistory'
import useGamePassAdditions from '../contexts/useGamePassAdditions'
import {useTRPCClient} from '../utils/trpc'
import {namedConsoles, normalizeConsoles} from '../utils/consoles'
import {hydrateCloudTitles, type CloudTitle} from '../utils/cloudlibrary'
import {filterGames, gameFilters, libraryFilters, libraryGames, ownedProducts, type GameFilter, type LibraryFilter} from '../utils/mygames'

const pageSize = 36
const emptyOwned = new Map<string,string>()

// Keep product metadata separate from account entitlements. Load a few small
// batches at a time so a large catalogue cannot block local console controls.
function useProductDetails(ids:string[],refresh:number) {
    const client = useTRPCClient()
    const cache = useQueryClient()
    const {getxCloudToken,getxHomeToken} = useAuth()
    const {market,language} = getxCloudToken().market ? getxCloudToken() : getxHomeToken()
    const [details,setDetails] = useState(new Map<string,CloudTitle>())
    const [loading,setLoading] = useState(false)
    const [failed,setFailed] = useState(false)
    useEffect(()=>{
        let current = true
        const load = async () => {
            setFailed(false)
            setLoading(true)
            const products = new Map<string,CloudTitle>()
            for(let start=0;start<ids.length && current;start+=72) {
                await Promise.all([0,24,48].map(async offset=>{
                    const productIds = ids.slice(start+offset,start+offset+24)
                    if (!productIds.length) return
                    try {
                        const items = await cache.fetchQuery({
                            queryKey:['console-store-art',market,language,productIds],
                            staleTime:30*60_000,retry:false,
                            queryFn:async ({signal})=>{
                                const result = await client.gamepass_console_products.query({market,language,productIds},{signal})
                                const placeholders = productIds.map(productId=>({id:productId,productId,name:'',publisher:'',entitled:false}))
                                return hydrateCloudTitles(placeholders,result)
                            },
                        })
                        for (const item of items) products.set(item.productId,item)
                    } catch { if(current) setFailed(true) }
                }))
                if(current) setDetails(new Map(products))
            }
            if(current) setLoading(false)
        }
        void load()
        return ()=>{current=false}
    },[client,cache,market,language,ids,refresh])
    return {details,loading,failed}
}

export default function MyGamesPage() {
    const {getWebToken} = useAuth()
    return <DashboardLayout><MyGames key={getWebToken().uhs}/></DashboardLayout>
}

function MyGames() {
    const {credentials,profile} = useXboxProfile()
    const history = useXboxTitleHistory(profile.data?.xuid)
    const {getxCloudToken,getxHomeToken,authState} = useAuth()
    const cloud = getxCloudToken()
    const market = cloud.market || getxHomeToken().market
    const {preferences,savePreferences} = useStreamPreferences()
    const [extra,setExtra]=useState<LibraryFilter>('all')
    const client = useTRPCClient()
    const [chosen,setChosen] = useState('')
    const [filter,setFilter] = useState<GameFilter>('all')
    const [search,setSearch] = useState('')
    const [order,setOrder] = useState('installed')
    const [limit,setLimit] = useState(pageSize)
    const [refresh,setRefresh] = useState(0)
    const devices = useQuery({
        queryKey:['install-consoles',credentials.uhs],
        queryFn:async ({signal})=>normalizeConsoles(await client.smartglass_consoles_list.query(credentials,{signal})),
        retry:false,
    })
    const appearances=new Map(preferences.consoleAppearances.filter(entry=>entry.account===credentials.uhs).map(entry=>[entry.id,entry]))
    const linked=namedConsoles(devices.data ?? [],appearances)
    const consoles=linked.filter(item=>item.remoteManagementEnabled)
    const device = chosen ? consoles.find(item=>item.id===chosen) : consoles[0]
    const location=linked.length>1 && device ? ' on '+device.name : ''
    const inventory = useQuery({
        queryKey:['xbox-console-library',credentials.uhs,device?.id],
        enabled:!!device,
        queryFn:({signal})=>client.smartglass_installed_apps.query({token:credentials,id:device!.id},{signal}),
        retry:false,
    })
    const owned = useQuery({
        queryKey:['my-games-owned',credentials.uhs,market],
        enabled:!!credentials.uhs,
        queryFn:async ({signal})=>{
            try {
                const ids=window.streamcloudDesktop
                    ? await window.streamcloudDesktop.accounts.ownedGames(credentials.uhs)
                    : await client.gamepass_owned_games.mutate({accessToken:authState?.userToken?.access_token ?? ''},{signal})
                return {products:new Map(ids.map(id=>[id,''])),limited:false}
            } catch (error) {
                signal.throwIfAborted()
                if (!cloud.token) throw error
                const products=ownedProducts(await client.gamepass_get_titles.query(cloud,{signal}))
                if (!products.size) throw error
                return {products,limited:true}
            }
        },
        retry:false,staleTime:5*60_000,
    })
    const pass = useQuery({
        queryKey:['console-game-pass',market,cloud.language],
        queryFn:({signal})=>client.gamepass_console_catalog.query({market,language:cloud.language},{signal}),
        retry:false,staleTime:30*60_000,
    })
    const passIds = useMemo(()=>new Set(pass.data ?? []),[pass.data])
    const ownedIds=owned.data?.products ?? emptyOwned
    const ids = useMemo(()=>[...new Set([...ownedIds.keys(),
        ...(inventory.data ?? []).flatMap(item=>item.kind==='game' && item.productId ? [item.productId] : []),
        ...passIds,
    ])],[ownedIds,passIds,inventory.data])
    const {details,failed,loading} = useProductDetails(ids,refresh)
    const games = useMemo(()=>libraryGames(inventory.data ?? [],ownedIds,passIds,details,history.data),
        [inventory.data,ownedIds,passIds,details,history.data])
    const namedOwned=useMemo(()=>new Set(games.filter(game=>game.owned).map(game=>game.productId)).size,[games])
    const additions=useGamePassAdditions(market,cloud.language,extra==='added')
    const added = useMemo(()=>new Set(additions.data),[additions.data])
    const matches = useMemo(()=>filterGames(games,filter,search,order,extra,added),[games,filter,search,order,extra,added])
    const historyFilter=extra==='played'||extra==='started'||extra==='complete'
    const busy = devices.isFetching || inventory.isFetching || owned.isFetching || pass.isFetching || (historyFilter && history.isFetching) || additions.isFetching
    const canManage = device && inventory.isSuccess && !devices.isError
    const reload = () => {
        void devices.refetch()
        if (profile.data?.xuid) void history.refetch()
        if (device) void inventory.refetch()
        void owned.refetch()
        void pass.refetch()
        if (extra==='added') void additions.refetch()
        setRefresh(n=>n+1)
    }

    return <>
        <Head><title>My Games · StreamCloud</title></Head>
        <header className="v3-page-header v3-games-heading">
            <h1>My Games</h1>
            <div className="v3-actions">
                {consoles.length>0 && <label><Gamepad2 size={19} aria-hidden="true"/>
                    <select className="v3-field" aria-label="Manage games on console" value={device?.id ?? ''}
                        onChange={event=>{setChosen(event.target.value);setLimit(pageSize)}}>
                        {!device && <option value="">Select Xbox</option>}
                        {consoles.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                </label>}
                <button className="v3-button v3-button-secondary" type="button" disabled={busy} onClick={reload}>
                    <RefreshCw size={16} aria-hidden="true"/> Refresh
                </button>
            </div>
        </header>
        <div className="v3-collections v3-games-collections" role="group" aria-label="Game collection">
            {(Object.keys(gameFilters) as GameFilter[]).map(key=><button type="button" key={key}
                disabled={(key==='available'||key==='installed') && !device}
                aria-pressed={key===filter} onClick={()=>{setFilter(key);setLimit(pageSize)}}>
                {gameFilters[key]}{(key==='installed'||key==='available') && location}
            </button>)}
        </div>
        <div className="v3-filters v3-section-spacing v3-library-filters">
            <label className="v3-search"><Search size={17} aria-hidden="true"/>
                <input type="search" className="v3-field" maxLength={100} aria-label="Search My Games" placeholder="Search My Games"
                    value={search} onChange={event=>{setSearch(event.target.value);setLimit(pageSize)}}/>
            </label>
            <select className="v3-field" aria-label="Filter My Games" value={extra} onChange={event=>{setExtra(event.target.value as LibraryFilter);setLimit(pageSize)}}>
                {Object.entries(libraryFilters).map(([value,label])=><option key={value} value={value}>{label}</option>)}
            </select>
            <select className="v3-field" aria-label="Sort My Games" value={order} onChange={event=>{setOrder(event.target.value);setLimit(pageSize)}}>
                <option value="installed">Installed first</option><option value="name">Name A–Z</option>
                <option value="played">Recently played</option><option value="size">Largest first</option><option value="recent">Last active</option>
            </select>
            <div className="v3-view-switch" role="group" aria-label="Library layout">
                {(['grid','list'] as const).map(layout=>{
                    const Icon=layout==='grid' ? LayoutGrid : List
                    const label=layout==='grid' ? 'Cover grid' : 'Compact list'
                    return <button key={layout} type="button" title={label} aria-label={label}
                        aria-pressed={preferences.libraryLayout===layout}
                        onClick={()=>savePreferences(previous=>({...previous,libraryLayout:layout}))}><Icon size={18} aria-hidden="true"/></button>
                })}
            </div>
        </div>
        {(historyFilter || order==='played') && (history.isError || profile.isError) &&
            <p className="v3-notice">Couldn’t load your Xbox play history. Refresh to try again.</p>}
        {devices.isError || inventory.isError ? <p className="v3-notice" role="alert">Couldn’t check your Xbox library. Refresh to manage games.</p>
            : !devices.isPending && !device && <p className="v3-notice">Select a linked Xbox with remote management enabled to manage installations.</p>}
        {owned.isError && <p className="v3-notice" role="alert">Couldn’t verify your game licences. Refresh or sign in again to retry.</p>}
        {filter==='owned' && owned.data?.limited && <p className="v3-notice">Couldn’t load your full library. Showing ownership confirmed by Cloud Gaming only.</p>}
        {filter==='owned' && !busy && !loading && namedOwned<ownedIds.size &&
            <p className="v3-muted">The Store returned titles for {namedOwned} of {ownedIds.size} owned games.</p>}
        {(pass.isError || failed) && <p className="v3-notice">Part of the catalogue couldn’t load. Refresh to try again.</p>}
        <p className="v3-browse-count" role="status">{extra==='added' && additions.isError && !additions.data ? 'Recent Game Pass additions unavailable. Refresh to retry.'
            : filter==='owned' && owned.isFetching ? 'Checking game licences…'
            : filter==='owned' && owned.isError && !owned.data ? 'Owned games unavailable.'
            : busy || loading ? (matches.length ? matches.length+' results · Loading more…' : 'Loading games…')
            : matches.length ? matches.length+' results'
            : filter==='owned' && extra==='all' && !search.trim() ? (ownedIds.size ? 'Game names unavailable.' : 'No active digital game licences found.')
            : 'No matching games.'}</p>
        <ul className="v3-my-games" data-layout={preferences.libraryLayout}>
            {matches.slice(0,limit).map(game=><LibraryGameCard key={game.key} game={game} xuid={profile.data?.xuid}
                device={device} canManage={Boolean(canManage)} location={location} revision={refresh}/>)}
        </ul>
        {matches.length>limit && <button className="v3-button v3-button-secondary v3-section-spacing" type="button" onClick={()=>setLimit(limit+pageSize)}>Show more games</button>}
    </>
}
