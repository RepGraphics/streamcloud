import {useMemo,useState} from 'react'
import {createPortal} from 'react-dom'
import {CheckCircle2,Pin,PinOff,RefreshCw,Trophy} from 'lucide-react'
import useXboxProfile from '../contexts/useXboxProfile'
import useXboxPresence from '../contexts/useXboxPresence'
import useXboxTitleHistory,{recentlyPlayed} from '../contexts/useXboxTitleHistory'
import useGameAchievements from '../contexts/useGameAchievements'
import {loadedAchievementItems} from '../utils/achievementprogress'
import type {WebStreamTarget} from '../utils/remotesession'
import type {RouterOutputs} from '../utils/trpc'
import {xboxStoreArtwork} from '../../shared/xboxart'
import GameArt from './gameart'

type Achievement=RouterOutputs['achievements_get_title']['items'][number]
type Props={target:WebStreamTarget;host:HTMLDivElement|null;active:boolean;connected:boolean}
const limit=3

function Goal({item,compact=false}:{item:Achievement;compact?:boolean}) {
    return <div className="v3-goal" data-earned={item.unlocked||undefined}>
        <strong>{item.unlocked && <CheckCircle2 size={14} aria-label="Unlocked"/>}{item.name}</strong>
        {item.description && (!compact || (!item.unlocked && !item.progress)) && <p>{item.description}</p>}
        {item.progress && <div className="v3-objective">
            <progress value={item.progress.current} max={item.progress.target} aria-label={item.name}/>
            <span>{item.progress.current.toLocaleString()} / {item.progress.target.toLocaleString()}</span>
        </div>}
        {!compact && <small>{item.unlocked?'Unlocked':'Locked'}{item.gamerscore!==undefined && ' · '+item.gamerscore+' G'}</small>}
    </div>
}

export default function StreamTracker(props:Props) {
    const {credentials,signedIn,profile}=useXboxProfile()
    if (!signedIn) return <p>Xbox sign-in is required to track achievements.</p>
    if (!profile.data) return profile.isError ? <button type="button" className="v3-button v3-button-secondary"
        onClick={()=>void profile.refetch()}>Retry Xbox profile</button> : <p role="status">Loading Xbox profile…</p>
    return <Tracker key={credentials.uhs+':'+profile.data.xuid} {...props} xuid={profile.data.xuid}/>
}

function Tracker({xuid,target,host,active,connected}:Props & {xuid:string}) {
    const history=useXboxTitleHistory(xuid)
    const games=useMemo(()=>recentlyPlayed(history.data,Infinity),[history.data])
    const presence=useXboxPresence(active && target.type==='home')
    const cloudId=target.type==='cloud'?target.xboxTitleId:undefined
    const suggested=target.type==='home' && games.find(game=>game.titleId===presence.data?.consoleTitleId)
    const [choice,setChoice]=useState('')
    const [pins,setPins]=useState<string[]>([])
    const [right,setRight]=useState(false)
    const [lockedOnly,setLockedOnly]=useState(true)
    const title=choice || cloudId || (suggested && suggested.titleId) || ''
    const game=games.find(row=>row.titleId===title)
    const name=game?.name || (title && title===cloudId ? target.name : '')
    const tracking=connected && pins.length>0
    const query=useGameAchievements(xuid,active||tracking?title:'',undefined,tracking)
    const items=loadedAchievementItems(query.data?.pages,item=>item.id)
    const pinned=items.filter(item=>pins.includes(item.id))
    const visible=items.filter(item=>!lockedOnly || !item.unlocked || pins.includes(item.id))
    const unlocked=items.filter(item=>item.unlocked).length
    const pending=query.isFetching || history.isFetching || presence.isFetching
    function toggle(id:string) {
        // Freeze the selection while tracking, even if account presence changes.
        setChoice(title)
        setPins(previous=>previous.includes(id)?previous.filter(pin=>pin!==id):[...previous,id].slice(0,limit))
    }
    return <section className="v3-tracker" aria-label="Achievement tracker">
        <header>
            <h3>Achievement tracker</h3>
            <button type="button" className="v3-playback-button" aria-label="Refresh achievements" disabled={pending} onClick={()=>{
                if(title) void query.refetch()
                if(target.type==='home' && process.env.NEXT_PUBLIC_BUILD_TARGET!=='web')void presence.refetch()
                void history.refetch()
            }}><RefreshCw size={16}/></button>
        </header>
        <label className="v3-setting">Game
            <select className="v3-field" value={title} onChange={event=>{setChoice(event.target.value);setPins([])}}>
                {!title && <option value="" disabled>Choose from Xbox history</option>}
                {cloudId && !games.some(item=>item.titleId===cloudId) && <option value={cloudId}>{target.name}</option>}
                {choice && !game && choice!==cloudId && <option value={choice}>Selected game</option>}
                {games.map(item=><option value={item.titleId} key={item.titleId}>{item.name}</option>)}
            </select>
        </label>
        {suggested && !choice && <small>Suggested from Xbox activity. Choose a different game if needed.</small>}
        {history.isError && <p role="status">Xbox game history is unavailable. Try refreshing.</p>}
        {!title && !history.isError && <p role="status">{pending?'Loading Xbox history…':games.length?'Choose a game to see its achievements.':'No played games reported by Xbox.'}</p>}
        {title && <>
            <div className="v3-tracker-title">
                <GameArt sources={(game?.urls??[]).map(url=>xboxStoreArtwork(url,160))} revision={history.dataUpdatedAt} lazy={false}/>
                <div><strong>{name||items[0]?.game||'Achievements'}</strong>
                    {game?.progress ? <p>{game.progress.currentAchievements} / {game.progress.totalAchievements} unlocked · {game.progress.currentGamerscore.toLocaleString()} G</p>
                        : !!items.length && <p>{unlocked} / {items.length} unlocked{query.hasNextPage?' so far':''}</p>}
                </div>
            </div>
            <div className="v3-tracker-actions">
                <label><input type="checkbox" checked={lockedOnly} onChange={event=>setLockedOnly(event.target.checked)}/> Locked only</label>
                <strong>{pins.length} / {limit} pinned</strong>
            </div>
            {pins.length>0 ? <div className="v3-tracker-actions">
                <button type="button" className="v3-playback-button" onClick={()=>setRight(!right)}>Move to {right?'left':'right'}</button>
                <button type="button" className="v3-playback-button" onClick={()=>setPins([])}>Clear pins</button>
            </div> : <small>Pin up to three goals to show them over the stream.</small>}
            {query.isPending && <p role="status">Loading achievements…</p>}
            {query.isError && <p role="status">Couldn’t update achievements. Try refreshing.</p>}
            {query.data && !visible.length && <p>No {lockedOnly?'locked ':''}achievements in these results.</p>}
            <ul>{visible.map(item=>{
                const checked=pins.includes(item.id)
                return <li key={item.id}>
                    <Goal item={item}/>
                    {(!item.unlocked || checked) && <button type="button" className="v3-playback-button" aria-label={'Pin '+item.name}
                        aria-pressed={checked} disabled={!checked && pins.length>=limit} onClick={()=>toggle(item.id)}>
                        {checked?<PinOff size={18}/>:<Pin size={18}/>}
                    </button>}
                </li>
            })}</ul>
            {query.hasNextPage && <button className="v3-playback-button" type="button" disabled={query.isFetching}
                onClick={()=>void query.fetchNextPage()}>Load more achievements</button>}
        </>}
        {host && tracking && pinned.length>0 && createPortal(<div className="v3-tracker-overlay" data-right={right||undefined}>
            <header><Trophy size={15}/><strong>{name||pinned[0].game||'Achievements'}</strong></header>
            {pinned.map(item=><Goal key={item.id} item={item} compact/>)}
            {query.isError && <small>Showing last known progress</small>}
        </div>,host)}
    </section>
}
