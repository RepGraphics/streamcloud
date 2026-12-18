import {useCallback,useEffect,useRef,useState} from 'react'
import Head from 'next/head'
import Link from 'next/link'
import {useRouter} from 'next/router'
import {ArrowRight, Gamepad2, History, LayoutGrid, Palette, Pin, Power, RefreshCw, Search, Stethoscope, X} from 'lucide-react'
import DashboardLayout from '../components/dashboardlayout'
import RemotePlay from '../components/remoteplay'
import {useAuth} from '../contexts/AuthContext'
import {useStreamPreferences} from '../contexts/StreamPreferencesContext'
import {useTRPCClient} from '../utils/trpc'
import {AuthAttempt} from '../contexts/authattempt'
import {combinedStorage,normalizeConsoles,searchConsoles,consoleReady,type ConsoleSummary} from '../utils/consoles'
import EditConsoleAppearance, {ConsoleArt} from '../components/consoleappearance'
import ConsolePlayCheck from '../components/consoleplaycheck'
import ConsoleLibrary, {DriveMeter} from '../components/consolelibrary'
import {consolePowerCheck,hasRemotePlayRegion,observeConsolePower,waitForConsoleWake,type ConsoleLookup} from '../utils/remoteplaycheck'
import type {ConsoleReference} from '../../shared/dashboardappearance'

const lookupTimeoutMs = 8_000

export default function ConsolesPage(){
    const router=useRouter()
    const {getWebToken,getxHomeToken,getUserRefreshToken,isAuthenticated,desktop,authState}=useAuth()
    const client=useTRPCClient()
    const {preferences,savePreferences,ready:preferencesReady,storageAvailable}=useStreamPreferences()
    const {uhs,token}=getWebToken()
    const authorized=Boolean(getxHomeToken().token&&(desktop||getUserRefreshToken()))
    const region=authorized&&hasRemotePlayRegion(authState?.streamingTokens?.xHomeToken?.data.offeringSettings?.regions)
    const [discovery,setDiscovery]=useState<{account:string;items:ConsoleSummary[]}>()
    const items=discovery?.account===uhs?discovery.items:[]
    const [loading,setLoading]=useState(true)
    const [failed,setFailed]=useState(false)
    const [lastShortcutMissing,setLastShortcutMissing]=useState(false)
    const openedLastShortcut=useRef(false)
    const [search,setSearch]=useState('')
    const [readyOnly,setReadyOnly]=useState(false)
    const [pinnedOnly,setPinnedOnly]=useState(false)
    const [editing,setEditing]=useState<ConsoleSummary|null>(null)
    const [libraryId,setLibraryId]=useState<string>()
    const [selected,setSelected]=useState<ConsoleSummary|null>(null)
    const [checking,setChecking]=useState<ConsoleSummary|null>(null)
    const [powerOffTarget,setPowerOffTarget]=useState<ConsoleSummary|null>(null)
    const [powering,setPowering]=useState<string|null>(null)
    const [powerFeedback,setPowerFeedback]=useState<{id:string;message:string;error:boolean}|null>(null)
    const attempts=useRef(new AuthAttempt())
    const powerAttempts=useRef(new AuthAttempt())
    const locked=useRef(false)
    const powerOffDialog=useRef<HTMLDialogElement|null>(null)
    const powerPending=useRef(false)
    const pinFocus=useRef<HTMLButtonElement|null>(null)
    const pinFilter=useRef<HTMLButtonElement>(null)
    const consoleSearch=useRef<HTMLInputElement>(null)
    // Never put bearer tokens into a query-cache key or browser storage.
    const load=useCallback(async()=>{
        if(locked.current||!isAuthenticated||!token||!uhs)return
        locked.current=true
        const attempt=attempts.current.begin()
        setLoading(true);setFailed(false);setLastShortcutMissing(false)
        const timeout=setTimeout(()=>{
            if(!attempt.current())return
            attempts.current.cancel()
            locked.current=false
            setFailed(true);setLoading(false)
        },lookupTimeoutMs)
        attempt.signal.addEventListener('abort',()=>clearTimeout(timeout),{once:true})
        try{
            const response=await client.smartglass_consoles_list.query({uhs,token},{signal:attempt.signal})
            if(attempt.current()){
                setDiscovery({account:uhs,items:normalizeConsoles(response)})
                setPowerFeedback(null)
            }
        }catch{
            if(attempt.current())setFailed(true)
        }finally{
            clearTimeout(timeout)
            if(attempt.current()){locked.current=false;setLoading(false)}
        }
    },[client,isAuthenticated,uhs,token])
    useEffect(()=>{
        setDiscovery(undefined);setFailed(false);setEditing(null);setSelected(null);setChecking(null)
        setLibraryId(undefined)
        setPowerOffTarget(null);setPowerFeedback(null);setPowering(null)
        if(isAuthenticated&&token&&uhs)void load()
        else setLoading(false)
        return()=>{
            attempts.current.cancel();locked.current=false
            powerAttempts.current.cancel();powerPending.current=false
        }
    },[load,isAuthenticated,uhs,token])
    useEffect(()=>{
        const button=pinFocus.current
        pinFocus.current=null
        if(!button||document.activeElement!==document.body)return
        if(button.isConnected)button.focus()
        else pinFilter.current?.focus()
    },[preferences.consolePins])
    useEffect(()=>{
        const dialog=powerOffDialog.current
        if(powerOffTarget)dialog?.showModal()
        return()=>{if(dialog?.open)dialog.close()}
    },[powerOffTarget])

    const togglePin=(id:string,button:HTMLButtonElement)=>{
        if(!preferencesReady)return
        pinFocus.current=button
        void savePreferences(previous=>{
            const matches=(pin:ConsoleReference)=>pin.account===uhs&&pin.id===id
            const consolePins=previous.consolePins.some(matches)
                ?previous.consolePins.filter(pin=>!matches(pin))
                :[{account:uhs,id},...previous.consolePins]
            return {...previous,consolePins}
        })
    }
    const appearances=new Map(preferences.consoleAppearances.filter(entry=>entry.account===uhs).map(entry=>[entry.id,entry]))
    const pinned=new Set(preferences.consolePins.filter(entry=>entry.account===uhs).map(entry=>entry.id))
    const consoleNames=items.map(item=>({...item,name:appearances.get(item.id)?.name??item.name,originalName:item.name}))
    const lastPlayedId=preferences.lastPlayedConsoles.find(entry=>entry.account===uhs)?.id
    const lastPlayed=consoleNames.find(item=>item.id===lastPlayedId)
    const canStart=authorized&&region&&!loading&&!failed
    const resumeLast=router.query.resume==='last-console'
    useEffect(()=>{
        if(!resumeLast){
            openedLastShortcut.current=false
            return
        }
        if(!router.isReady||!preferencesReady||!isAuthenticated||!uhs||!token||loading||openedLastShortcut.current)return
        openedLastShortcut.current=true
        if(canStart){
            if(lastPlayed&&consoleReady(lastPlayed))setSelected(lastPlayed)
            else setLastShortcutMissing(true)
        }
        void router.replace('/consoles/',undefined,{shallow:true}).catch(()=>{})
    },[router,resumeLast,preferencesReady,isAuthenticated,uhs,token,loading,canStart,lastPlayed])
    const visible=searchConsoles(consoleNames.filter(item=>(!readyOnly||consoleReady(item))&&(!pinnedOnly||pinned.has(item.id))),search,pinned)
    const hasDiscoveredPins=items.some(item=>pinned.has(item.id))
    const checkedConsole=checking?consoleNames.find(item=>item.id===checking.id):undefined
    const libraryDevice=consoleNames.find(item=>item.id===libraryId && item.remoteManagementEnabled)
    const lookup:ConsoleLookup=failed?{state:'unavailable'}:checkedConsole?{state:'found',console:checkedConsole}:{state:'missing'}
    const rememberConsole=(id:string|null)=>{
        if(!uhs||lastPlayedId===(id??undefined))return
        void savePreferences(previous=>{
            const others=previous.lastPlayedConsoles.filter(entry=>entry.account!==uhs)
            return {...previous,lastPlayedConsoles:id?[{account:uhs,id},...others]:others}
        })
    }
    const openCheck=(target:ConsoleSummary)=>{setChecking(target);void load()}
    const nativeWake=desktop?window.greenlightDesktop?.consoles?.wake:undefined
    const wakeConsole=nativeWake??(process.env.NEXT_PUBLIC_BUILD_TARGET==='android'&&uhs&&token
        ? (id:string,signal?:AbortSignal)=>client.smartglass_wake_console.mutate({token:{uhs,token},id},{signal})
        : undefined)
    const lookupConsole=async(id:string,signal:AbortSignal)=>normalizeConsoles(
        await client.smartglass_consoles_list.query({uhs,token},{signal}),
    ).find(item=>item.id===id)
    const requestPower=async(target:ConsoleSummary,wake:boolean)=>{
        if(!token||!uhs||loading||failed||powerPending.current)return
        powerPending.current=true
        const attempt=powerAttempts.current.begin()
        setPowering(target.id)
        setPowerFeedback({id:target.id,message:wake?'Waking Xbox…':'Requesting power off…',error:false})
        try{
            const result=wake
                ? await wakeConsole?.(target.id,attempt.signal)
                : await client.smartglass_power_off_console.mutate({token:{uhs,token},id:target.id},{signal:attempt.signal})
            if(!attempt.current())return
            if(!wake)setPowerOffTarget(null)
            if(!result||result==='unavailable'){
                setPowerFeedback({id:target.id,message:target.name+' is unavailable for remote management. Refresh the console list and try again.',error:true})
                return
            }
            setPowerFeedback({id:target.id,message:wake?'Waiting for Xbox to wake…':'Waiting for standby or power off…',error:false})
            const signal=AbortSignal.any([attempt.signal,AbortSignal.timeout(25000)])
            const updated=await observeConsolePower(state=>{
                const power=consolePowerCheck(state).value
                return wake?power==='On':power==='Off'||power==='Standby'
            },pending=>lookupConsole(target.id,pending),signal).catch(()=>undefined)
            if(!attempt.current())return
            if(updated){
                setDiscovery(previous=>previous?.account===uhs
                    ? {...previous,items:previous.items.map(item=>item.id===target.id?updated:item)}:previous)
                const power=consolePowerCheck(updated.powerState).value.toLowerCase()
                setPowerFeedback({id:target.id,message:target.name+(power==='standby'?' is in standby.':' is '+power+'.'),error:false})
            }else{
                setPowerFeedback({id:target.id,message:'Xbox hasn’t confirmed the power change for '+target.name+'. Refresh to check its status.',error:true})
            }
        }catch{
            if(attempt.current()){
                if(!wake)setPowerOffTarget(null)
                setPowerFeedback({id:target.id,message:'Couldn’t confirm the '+(wake?'wake':'power-off')+' request for '+target.name+'. Refresh to check its status before retrying.',error:true})
            }
        }finally{
            if(attempt.current()){powerPending.current=false;setPowering(null)}
        }
    }
    const check=checking&&<ConsolePlayCheck name={checkedConsole?.name??checking.name} lookup={lookup} loading={loading}
        account={{authorized,region}} onRefresh={load} onClose={()=>setChecking(null)}
        onWake={wakeConsole}
        onOpenSetup={selected?undefined:()=>{if(checkedConsole){setChecking(null);setSelected(checkedConsole)}}}/>
    if(selected)return <RemotePlay target={{id:selected.id,name:selected.name,type:'home'}}
        onExit={()=>{setChecking(null);setSelected(null)}} onPlaybackReady={()=>rememberConsole(selected.id)}
        prepareConsole={wakeConsole?(signal,onWake)=>waitForConsoleWake(
            items.find(item=>item.id===selected.id)??selected,
            pending=>wakeConsole(selected.id,pending),
            pending=>lookupConsole(selected.id,pending),
            signal,onWake,
        ):undefined}
        onCheckConsole={()=>openCheck(selected)} consoleCheck={check}/>
    return <DashboardLayout>
        <Head><title>StreamCloud — My Consoles</title></Head>
        <header className="v3-page-header v3-consoles-header">
            <div><h1>My Consoles</h1><p>Stream games from your own Xbox with Remote Play.</p></div>
            <div className="v3-actions">
            <Link href="/my-games/" className="v3-button v3-button-secondary"><LayoutGrid size={16} aria-hidden="true"/> My Games</Link>
            <button type="button" className="v3-button v3-button-secondary" disabled={loading||Boolean(powering)||!token||!uhs} onClick={()=>void load()}><RefreshCw size={16} aria-hidden="true"/> Refresh</button>
            </div>
        </header>
        {lastShortcutMissing&&<p className="v3-notice" role="status">The last played Xbox isn’t available for Remote Play. Choose another console below.</p>}
        {lastPlayed&&<section className="v3-panel v3-console-shortcut" aria-labelledby="v3-last-console-title">
            <div className="v3-console-shortcut-name">
                <span className="v3-console-icon"><History size={21} aria-hidden="true"/></span>
                <div><h2 id="v3-last-console-title">Last played console</h2><p>{lastPlayed.name}</p></div>
            </div>
            <div className="v3-actions">
                <button type="button" disabled={!canStart||!consoleReady(lastPlayed)||powering===lastPlayed.id} className="v3-button v3-button-primary"
                    aria-label={'Open stream setup for '+lastPlayed.name} onClick={()=>setSelected(lastPlayed)}>
                    Open stream setup <ArrowRight size={16} aria-hidden="true"/>
                </button>
                <button type="button" className="v3-button v3-button-secondary v3-icon-button" aria-label="Clear last played console" title="Clear last played console" onClick={()=>{
                    consoleSearch.current?.focus();rememberConsole(null)
                }}><X size={17} aria-hidden="true"/></button>
            </div>
        </section>}
        <div className="v3-filters v3-section-spacing v3-browse-filters">
            <label className="v3-search"><Search size={17} aria-hidden="true"/>
                <input ref={consoleSearch} type="search" className="v3-field" aria-label="Search consoles" placeholder="Search consoles" maxLength={100} value={search} onChange={event=>setSearch(event.target.value)}/>
            </label>
            <select className="v3-field" aria-label="Console availability" value={readyOnly?'ready':'all'} onChange={event=>setReadyOnly(event.target.value==='ready')}>
                <option value="all">All consoles</option><option value="ready">Remote Play enabled</option>
            </select>
            <button type="button" ref={pinFilter} className="v3-button v3-button-secondary v3-console-pin-filter" aria-pressed={pinnedOnly}
                disabled={!preferencesReady} onClick={()=>setPinnedOnly(value=>!value)}><Pin size={16} aria-hidden="true"/> Pinned only</button>
        </div>
        <section aria-busy={loading} aria-label="Xbox consoles" className="v3-section-spacing">
            {!storageAvailable&&<p className="v3-notice" role="status">Preference storage is unavailable. Changes apply until this window closes.</p>}
            {loading&&<p role="status">{items.length?'Refreshing consoles…':'Loading consoles…'}</p>}
            {(!token||!uhs)&&<p className="v3-notice" role="alert">Xbox account authorization is unavailable. Sign in again.</p>}
            {token&&uhs&&(!authorized||!region)&&<p className="v3-notice" role="status">{authorized?'Xbox returned no usable streaming region. Reopen your Xbox account to refresh it.':'Remote Play authorization is unavailable. Reopen your Xbox account to refresh it.'}</p>}
            {failed&&<p className="v3-notice" role="alert">{items.length?'Couldn’t refresh Xbox consoles. Showing the last loaded list.':'Unable to retrieve consoles. Check your connection and try again.'}</p>}
            {!loading&&!failed&&token&&uhs&&visible.length===0&&<div className="v3-panel v3-empty">
                <Gamepad2 size={32} aria-hidden="true"/>
                <h2>{items.length===0?'No consoles found':pinnedOnly&&!hasDiscoveredPins?'No pinned consoles':'No matching consoles'}</h2>
                <p>{items.length===0?'Sign in on your Xbox and turn on remote features in its settings, then refresh.'
                    :pinnedOnly&&!hasDiscoveredPins?'Show all consoles to pin an Xbox.':'Try another name or availability filter.'}</p>
            </div>}
            <div className="v3-console-grid">
                {visible.map(item=>{
                    const ready=consoleReady(item)
                    const power=consolePowerCheck(item.powerState).value
                    const feedback=powerFeedback?.id===item.id?powerFeedback:null
                    const storage=combinedStorage(item.drives)
                    const openLibrary=(event:React.MouseEvent<HTMLButtonElement>)=>{
                        event.currentTarget.focus({preventScroll:true})
                        setLibraryId(item.id)
                    }
                    const canManage=item.remoteManagementEnabled===true
                    const powerDisabled=loading||failed||Boolean(powering)
                    const appearance=appearances.get(item.id)
                    const isPinned=pinned.has(item.id)
                    return <article key={item.id} className="v3-panel v3-console-card v3-console-device" data-pinned={isPinned}>
                        <div className="v3-console-card-visual">
                            <ConsoleArt icon={appearance?.icon} image={appearance?.image}/>
                            <span className="v3-console-power" data-state={power}><Power size={14} aria-hidden="true"/>{powering===item.id?'Updating…':feedback?.error?'Unconfirmed':power}</span>
                        </div>
                        <div className="v3-console-card-content">
                            <div className="v3-console-heading">
                                <h2>{item.name}</h2>
                                <button type="button" className="v3-button v3-icon-button v3-console-pin" aria-label={'Pin '+item.name}
                                    aria-pressed={isPinned} title={isPinned?'Unpin console':'Pin console'} disabled={!preferencesReady}
                                    onClick={event=>togglePin(item.id,event.currentTarget)}><Pin size={17} aria-hidden="true" fill={isPinned?'currentColor':'none'}/></button>
                            </div>
                            {item.originalName!==item.name&&<p className="v3-muted">Xbox name · {item.originalName}</p>}
                            <p className={ready?'v3-console-ready':'v3-muted'}>{ready?'Remote Play enabled':'Check this Xbox’s Remote Play setup.'}</p>
                            {storage && (canManage ? <button type="button" className="v3-storage-open" aria-haspopup="dialog"
                                disabled={powerDisabled} onClick={openLibrary} aria-label={'Storage on '+item.name+', '+storage.name}>
                                <DriveMeter drive={storage}/>
                            </button> : <DriveMeter drive={storage}/>)}
                            {canManage && <button className="v3-console-library-open" type="button" disabled={powerDisabled}
                                aria-haspopup="dialog" aria-label={'My games and apps on '+item.name} onClick={openLibrary}>
                                <LayoutGrid size={18} aria-hidden="true"/> My games &amp; apps <ArrowRight size={16} aria-hidden="true"/>
                            </button>}
                            <div className="v3-actions">
                                <button type="button" disabled={!ready||!canStart||powering===item.id} className="v3-button v3-button-primary" onClick={()=>setSelected(item)}>Remote Play <ArrowRight size={16} aria-hidden="true"/></button>
                                <button type="button" disabled={Boolean(powering)} className="v3-button v3-button-secondary" aria-label={'Check Remote Play for '+item.name} onClick={()=>openCheck(item)}><Stethoscope size={16} aria-hidden="true"/> Check Remote Play</button>
                                <button type="button" disabled={!preferencesReady} className="v3-button v3-button-secondary" aria-label={'Personalize '+item.name} onClick={()=>setEditing({...item,name:item.originalName})}><Palette size={16} aria-hidden="true"/> Personalize</button>
                                {canManage&&(feedback?.error||power==='Unknown')&&<button type="button" disabled={loading||Boolean(powering)}
                                    className="v3-button v3-button-secondary" onClick={()=>void load()}><RefreshCw size={16} aria-hidden="true"/> Check power</button>}
                                {canManage&&!feedback?.error&&power==='On'&&
                                    <button type="button" disabled={powerDisabled} className="v3-button v3-button-secondary" aria-label={'Power off '+item.name}
                                        onClick={()=>{setPowerFeedback(null);setPowerOffTarget(item)}}><Power size={16} aria-hidden="true"/> Power off</button>}
                                {canManage&&!feedback?.error&&wakeConsole&&(power==='Standby'||power==='Off')&&
                                    <button type="button" disabled={powerDisabled} className="v3-button v3-button-secondary" aria-label={'Wake '+item.name}
                                        onClick={()=>void requestPower(item,true)}><Power size={16} aria-hidden="true"/> Wake Xbox</button>}
                            </div>
                            {feedback&&<p className="v3-notice" role={feedback.error?'alert':'status'}>{feedback.message}</p>}
                        </div>
                    </article>
                })}
            </div>
        </section>
        {check}
        {libraryDevice && <ConsoleLibrary device={libraryDevice} onClose={()=>setLibraryId(undefined)}
            onSetup={canStart && consoleReady(libraryDevice) ? ()=>{setLibraryId(undefined);setSelected(libraryDevice)} : undefined}/>}
        {editing&&<EditConsoleAppearance key={editing.id} originalName={editing.name}
            value={appearances.get(editing.id)??{account:uhs,id:editing.id,icon:'console'}}
            onClose={()=>setEditing(null)}
            onSave={value=>savePreferences(previous=>({...previous,consoleAppearances:[
                value,...previous.consoleAppearances.filter(entry=>entry.account!==uhs||entry.id!==editing.id),
            ]}))}/>}
        <dialog className="v3-game-dialog" ref={powerOffDialog} aria-labelledby="v3-console-power-title"
            onCancel={event=>{event.preventDefault();if(!powerPending.current)setPowerOffTarget(null)}}>
            <div className="v3-game-dialog-body">
                <h2 id="v3-console-power-title">Power off {powerOffTarget?.name ?? 'Xbox'}?</h2>
                <p>This turns off the console according to its power settings and ends any Remote Play session using it.</p>
                <div className="v3-actions">
                    <button className="v3-button v3-button-secondary" type="button" disabled={Boolean(powering)}
                        onClick={()=>setPowerOffTarget(null)}>Cancel</button>
                    <button className="v3-button v3-button-primary" type="button" disabled={Boolean(powering)||loading||failed||!token||!uhs}
                        onClick={()=>{if(powerOffTarget)void requestPower(powerOffTarget,false)}}>{powering?'Sending request…':'Power off Xbox'}</button>
                </div>
            </div>
        </dialog>
    </DashboardLayout>
}
