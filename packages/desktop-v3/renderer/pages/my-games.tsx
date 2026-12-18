import {useEffect, useMemo, useState} from 'react'
import Head from 'next/head'
import {useQuery, useQueryClient} from '@tanstack/react-query'
import {Gamepad2, RefreshCw, Search} from 'lucide-react'
import DashboardLayout from '../components/dashboardlayout'
import ConsoleGameAction from '../components/consolegameaction'
import GameArt from '../components/gameart'
import {useAuth} from '../contexts/AuthContext'
import {useStreamPreferences} from '../contexts/StreamPreferencesContext'
import useXboxProfile from '../contexts/useXboxProfile'
import useXboxTitleHistory from '../contexts/useXboxTitleHistory'
import {useTRPCClient} from '../utils/trpc'
import {driveLabel, namedConsoles, normalizeConsoles, storageSize} from '../utils/consoles'
import {hydrateCloudTitles, type CloudTitle} from '../utils/cloudlibrary'
import {filterGames, gameFilters, libraryGames, ownedProducts, type GameFilter} from '../utils/mygames'
import {xboxStoreArtwork} from '../../shared/xboxart'

const pageSize = 36
const emptyOwned = new Map<string,string>()

// Keep product metadata separate from account entitlements. Load a few small
// batches at a time so a large catalogue cannot block local console controls.
function useProductDetails(ids:string[],refresh:number) {
    const client = useTRPCClient()
    const cache = useQueryClient()
    const {getxCloudToken,getxHomeToken} = useAuth()
    const {market,language,token} = getxCloudToken().token ? getxCloudToken() : getxHomeToken()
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
                                const result = await client.gamepass_batch_productids.query({token:{market,language,token},productIds},{signal})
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
        if (token) void load()
        else {setLoading(false);setFailed(ids.length>0)}
        return ()=>{current=false}
    },[client,cache,market,language,token,ids,refresh])
    return {details,loading,failed}
}

export default function MyGamesPage() {
    const {getWebToken} = useAuth()
    return <DashboardLayout><MyGames key={getWebToken().uhs}/></DashboardLayout>
}

function MyGames() {
    const {credentials,profile} = useXboxProfile()
    const history = useXboxTitleHistory(profile.data?.xuid)
    const {getxCloudToken,getxHomeToken} = useAuth()
    const cloud = getxCloudToken()
    const market = cloud.market || getxHomeToken().market
    const {preferences} = useStreamPreferences()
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
        enabled:!!cloud.token,
        queryFn:async ({signal})=>ownedProducts(await client.gamepass_get_titles.query(cloud,{signal})),
        retry:false,staleTime:5*60_000,
    })
    const pass = useQuery({
        queryKey:['console-game-pass',market,cloud.language],
        queryFn:({signal})=>client.gamepass_console_catalog.query({market,language:cloud.language},{signal}),
        retry:false,staleTime:30*60_000,
    })
    const passIds = useMemo(()=>new Set(pass.data ?? []),[pass.data])
    const ids = useMemo(()=>[...new Set([...(owned.data ?? emptyOwned).keys(),...passIds,
        ...(inventory.data ?? []).flatMap(item=>item.kind==='game' && item.productId ? [item.productId] : []),
    ])],[owned.data,passIds,inventory.data])
    const {details,failed,loading} = useProductDetails(ids,refresh)
    const games = useMemo(()=>libraryGames(inventory.data ?? [],owned.data ?? emptyOwned,passIds,details),
        [inventory.data,owned.data,passIds,details])
    const matches = filterGames(games,filter,search,order)
    const artwork = new Map(history.data?.map(item=>[item.titleId,item.urls]))
    const busy = devices.isFetching || inventory.isFetching || owned.isFetching || pass.isFetching
    const canManage = device && inventory.isSuccess && !devices.isError
    const reload = () => {
        void devices.refetch()
        if (device) void inventory.refetch()
        if (cloud.token) void owned.refetch()
        void pass.refetch()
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
        <div className="v3-filters v3-section-spacing">
            <label className="v3-search"><Search size={17} aria-hidden="true"/>
                <input type="search" className="v3-field" maxLength={100} aria-label="Search My Games" placeholder="Search My Games"
                    value={search} onChange={event=>{setSearch(event.target.value);setLimit(pageSize)}}/>
            </label>
            <select className="v3-field" aria-label="Sort My Games" value={order} onChange={event=>{setOrder(event.target.value);setLimit(pageSize)}}>
                <option value="installed">Installed first</option><option value="name">Name A–Z</option>
                <option value="size">Largest first</option><option value="recent">Last active</option>
            </select>
        </div>
        {devices.isError || inventory.isError ? <p className="v3-notice" role="alert">Couldn’t check your Xbox library. Refresh to manage games.</p>
            : !devices.isPending && !device && <p className="v3-notice">Select a linked Xbox with remote management enabled to manage installations.</p>}
        {filter==='owned' && <p className="v3-muted">Owned shows purchases identified by Xbox Cloud Gaming. Other purchases may be missing.</p>}
        {(!cloud.token || owned.isError) && <p className="v3-notice">Xbox ownership information is unavailable. Reopen your account to try again.</p>}
        {(pass.isError || failed) && <p className="v3-notice">Part of the catalogue couldn’t load. Refresh to try again.</p>}
        <p className="v3-browse-count" role="status">{busy || loading ? 'Loading games…' : matches.length ? matches.length+' results' : 'No matching games.'}</p>
        <ul className="v3-my-games">
            {matches.slice(0,limit).map(game=>{
                const copy = game.installed
                const drive = device && copy ? driveLabel(device,copy.drive) : undefined
                const images = copy?.titleId ? artwork.get(copy.titleId) : undefined
                return <li key={game.key}>
                    <GameArt sources={[game.art,...(images ?? []).map(url=>xboxStoreArtwork(url,192))]} revision={refresh}/>
                    <div className="v3-my-game-copy">
                        <strong>{game.name}</strong>
                        <small>{[game.owned && 'Owned',game.pass && 'Game Pass',copy && 'Installed'+location].filter(Boolean).join(' · ')}</small>
                        {copy && <small>{[drive,copy.bytes!==undefined && storageSize(copy.bytes)].filter(Boolean).join(' · ')}</small>}
                        {canManage && device && (copy ? copy.gameKey ?
                            <ConsoleGameAction action="uninstall" gameKey={copy.gameKey} name={game.name} device={device} drive={drive}/>
                            : <small>Xbox didn’t identify a unique copy. Manage on console.</small>
                            : game.productId && <ConsoleGameAction action="install" name={game.name} productId={game.productId} device={device}/>)}
                    </div>
                </li>
            })}
        </ul>
        {matches.length>limit && <button className="v3-button v3-button-secondary v3-section-spacing" type="button" onClick={()=>setLimit(limit+pageSize)}>Show more games</button>}
    </>
}
