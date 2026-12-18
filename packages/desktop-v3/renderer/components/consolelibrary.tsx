import {useEffect, useRef, useState} from 'react'
import Link from 'next/link'
import {useQuery} from '@tanstack/react-query'
import {Blocks, ChevronDown, Gamepad2, HardDrive, LayoutGrid, Play, RefreshCw, Search, Trophy, X} from 'lucide-react'
import {useAuth} from '../contexts/AuthContext'
import useXboxProfile from '../contexts/useXboxProfile'
import useXboxTitleHistory from '../contexts/useXboxTitleHistory'
import {driveKey, driveLabel, storageSize, type ConsoleDrive, type ConsoleSummary} from '../utils/consoles'
import {useTRPCClient} from '../utils/trpc'
import {xboxStoreArtwork} from '../../shared/xboxart'
import GameArt from './gameart'
import ConsoleGameAction from './consolegameaction'

const kinds = {game:'Games', app:'Apps', addon:'Add-ons'}
const pageSize = 36

export function DriveMeter({drive}: {drive: Pick<ConsoleDrive,'name'|'free'|'total'>}) {
    return <span className="v3-drive-meter">
        <span><HardDrive size={16} aria-hidden="true"/>{drive.name}</span>
        <progress aria-label={'Used space on ' + drive.name} value={drive.total - drive.free} max={drive.total}/>
        <small>{storageSize(drive.free)} free of {storageSize(drive.total)}</small>
    </span>
}

export default function ConsoleLibrary({device, onClose, onSetup}: {
    device: ConsoleSummary
    onClose: () => void
    onSetup?: () => void
}) {
    const dialog = useRef<HTMLDialogElement>(null)
    const {getxCloudToken} = useAuth()
    const {credentials, profile} = useXboxProfile()
    const client = useTRPCClient()
    const titles = useQuery({
        queryKey: ['xbox-console-library', credentials.uhs, device.id],
        queryFn: ({signal}) => client.smartglass_installed_apps.query({token: credentials, id: device.id}, {signal}),
        staleTime: 60_000,
        retry: false,
    })
    const history = useXboxTitleHistory(profile.data?.xuid)
    const art = new Map(history.data?.map(item => [item.titleId, item.urls]))
    const drives = device.drives ?? []
    const [drive, setDrive] = useState('')
    const [kind, setKind] = useState<keyof typeof kinds | 'all'>('all')
    const [query, setQuery] = useState('')
    const [sort, setSort] = useState('name')
    const [limit, setLimit] = useState(pageSize)
    const search = query.trim().toLocaleLowerCase()
    const library = (titles.data ?? []).filter(item => (!drive || driveKey(item.drive) === driveKey(drive)) && item.name.toLocaleLowerCase().includes(search))
    const matches = library.filter(item => kind === 'all' || item.kind === kind).sort((a,b) => {
        const byName = a.name.localeCompare(b.name)
        if (sort === 'size') return (b.bytes ?? -1) - (a.bytes ?? -1) || byName
        if (sort === 'recent') return (b.lastActive ?? 0) - (a.lastActive ?? 0) || byName
        return byName
    })
    useEffect(() => {
        const element = dialog.current
        element?.showModal()
        return () => {if (element?.open) element.close()}
    }, [])

    const close = () => {dialog.current?.close(); onClose()}
    return <dialog ref={dialog} className="v3-game-dialog v3-console-library" aria-labelledby="v3-console-library-title"
        onCancel={event => {if(event.target===event.currentTarget){event.preventDefault(); close()}}}>
        <header>
            <div><p>{device.name}</p><h2 id="v3-console-library-title">My games &amp; apps</h2></div>
            {onSetup && <button className="v3-button v3-button-primary" type="button" onClick={onSetup}><Play size={16} aria-hidden="true"/> Remote Play</button>}
            <button type="button" aria-label="Refresh titles" title="Refresh titles" className="v3-button v3-button-secondary v3-icon-button"
                disabled={titles.isFetching} onClick={() => void titles.refetch()}><RefreshCw size={17} aria-hidden="true"/></button>
            <button type="button" aria-label="Close console library" className="v3-button v3-button-secondary v3-icon-button" onClick={close}><X size={19} aria-hidden="true"/></button>
        </header>
        <div className="v3-library-content">
            {drives.length > 0 && <div className="v3-library-drives" role="group" aria-label="Filter by storage drive">
                {drives.map(item => <button key={item.id} type="button" aria-pressed={item.id === drive}
                    onClick={() => {setDrive(item.id === drive ? '' : item.id); setLimit(pageSize)}}>
                    <DriveMeter drive={item}/>
                </button>)}
            </div>}
            {titles.isFetching && <p role="status">Loading installed titles…</p>}
            {titles.isError && <div className="v3-notice" role="alert">
                {titles.data ? 'Couldn’t refresh this library. Showing the last loaded titles.' : 'Couldn’t load installed titles. Check the console connection and remote features.'}
                <button type="button" className="v3-button v3-button-secondary" disabled={titles.isFetching} onClick={() => void titles.refetch()}>Retry</button>
            </div>}
            {titles.data?.length === 0 && <p className="v3-muted">Xbox reported no installed titles for this console.</p>}
            {Boolean(titles.data?.length) && <>
                <div className="v3-library-tools">
                    <label className="v3-search"><Search size={17} aria-hidden="true"/>
                        <input className="v3-field" aria-label="Search installed titles" placeholder="Search installed titles" type="search" maxLength={100}
                            value={query} onChange={event => {setQuery(event.target.value); setLimit(pageSize)}}/>
                    </label>
                    <select className="v3-field" aria-label="Sort installed titles" value={sort} onChange={event => {setSort(event.target.value); setLimit(pageSize)}}>
                        <option value="name">Name A–Z</option><option value="size">Largest first</option><option value="recent">Last active</option>
                    </select>
                </div>
                <div className="v3-collections" role="group" aria-label="Installed content">
                    {(['all','game','app','addon'] as const).map(type => <button key={type} type="button" aria-pressed={kind === type}
                        onClick={() => {setKind(type); setLimit(pageSize)}}>
                        {type === 'all' ? 'All' : kinds[type]} <span>{type === 'all' ? library.length : library.filter(item => item.kind === type).length}</span>
                    </button>)}
                </div>
                {matches.length === 0 && <div className="v3-actions"><p role="status">No matching titles.</p>
                    <button type="button" className="v3-button v3-button-secondary" onClick={() => {setDrive(''); setKind('all'); setQuery('')}}>Clear filters</button>
                </div>}
                <ul className="v3-installed-list">
                    {matches.slice(0, limit).map((item,index) => {
                        const Icon = item.kind === 'game' ? Gamepad2 : item.kind === 'app' ? LayoutGrid : Blocks
                        const images = item.titleId && item.kind === 'game' ? art.get(item.titleId) : undefined
                        const storage = driveLabel(device,item.drive)
                        return <li key={item.gameKey ?? JSON.stringify([item.name, item.drive, item.kind, index])}>
                            <details>
                                <summary>
                                    {images?.length ? <GameArt sources={images.map(url => xboxStoreArtwork(url, 128))} revision={history.dataUpdatedAt}/> :
                                        <span className="v3-installed-icon"><Icon size={24} aria-hidden="true"/></span>}
                                    <span><strong>{item.name}</strong>
                                        <small>{[item.kind === 'game' ? 'Game' : item.kind === 'app' ? 'App' : 'Add-on', item.bytes !== undefined && storageSize(item.bytes)].filter(Boolean).join(' · ')}</small>
                                    </span>
                                    <ChevronDown size={17} aria-hidden="true"/>
                                </summary>
                                <div>
                                    <p>{item.kind!=='game' && storage+' · '}{item.lastActive ? 'Last active ' + new Date(item.lastActive).toLocaleDateString() : 'No activity date'}</p>
                                    {item.kind === 'game' && <div className="v3-actions">
                                        {item.titleId && <Link href={{pathname:'/achievements/',query:{title:item.titleId}}} className="v3-button v3-button-secondary"><Trophy size={15} aria-hidden="true"/> Achievements</Link>}
                                        {getxCloudToken().token && <Link href={{pathname:'/home/',query:{search:item.name}}} className="v3-button v3-button-secondary"><Search size={15} aria-hidden="true"/> Search Cloud Gaming</Link>}
                                        {item.gameKey && item.launchable && device.powerState.trim().toLowerCase()==='on' &&
                                            <ConsoleGameAction name={item.name} device={device} drive={storage} action="launch" gameKey={item.gameKey}/>}
                                    </div>}
                                </div>
                            </details>
                            {item.kind==='game' && <div className="v3-installed-controls">
                                <small>{storage}</small>
                                {item.gameKey ? <ConsoleGameAction name={item.name} device={device} drive={storage} action="uninstall" gameKey={item.gameKey}/>
                                    : <p>Xbox didn’t identify a unique copy. Refresh titles or uninstall on the console.</p>}
                            </div>}
                        </li>
                    })}
                </ul>
                {matches.length > limit && <button className="v3-button v3-button-secondary" type="button" onClick={() => setLimit(limit + pageSize)}>Show more titles</button>}
            </>}
        </div>
    </dialog>
}
