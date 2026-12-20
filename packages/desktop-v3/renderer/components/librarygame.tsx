import {useEffect, useRef, useState} from 'react'
import Link from 'next/link'
import {CheckCircle2, Clock3, HardDrive, Search, Trophy, X} from 'lucide-react'
import GameArt from './gameart'
import ConsoleGameAction from './consolegameaction'
import {useAuth} from '../contexts/AuthContext'
import useXboxPlaytime from '../contexts/useXboxPlaytime'
import {driveLabel, storageSize, type ConsoleSummary} from '../utils/consoles'
import {playtimeLabel, type LibraryGame} from '../utils/mygames'
import {xboxStoreArtwork} from '../../shared/xboxart'

type Props = {
    game:LibraryGame
    xuid?:string
    device?:ConsoleSummary
    canManage:boolean
    location:string
    revision:number
}

function gameSources(game:LibraryGame) {
    return [game.art,...(game.title?.urls ?? []).map(url=>xboxStoreArtwork(url,360))]
}

function GameCommand({game,device,canManage}:Props) {
    if (!device || !canManage || game.pcOnly) return null
    const copy=game.installed
    if (!copy) return game.productId ? <ConsoleGameAction action="install" name={game.name} productId={game.productId} device={device}/> : null
    if (!copy.gameKey) return <small>Xbox couldn’t identify this copy. Manage it on the console.</small>
    return <ConsoleGameAction action="uninstall" name={game.name} gameKey={copy.gameKey} device={device} drive={driveLabel(device,copy.drive)}/>
}

function GameHub({onClose,...props}:Props & {onClose:()=>void}) {
    const {game,xuid,device,canManage,revision}=props
    const {title,details,installed:copy}=game
    const id=copy?.titleId ?? details?.xboxTitleId
    const dialog=useRef<HTMLDialogElement>(null)
    const {getxCloudToken}=useAuth()
    const time=useXboxPlaytime(xuid,title?.played ? [title.titleId] : [])
    const minutes=id && time.data?.[id]
    const progress=title?.progress
    useEffect(()=>{
        const element=dialog.current
        element?.showModal()
        return ()=>{if (element?.open) element.close()}
    },[])
    return <dialog ref={dialog} className="v3-game-dialog v3-library-hub" aria-labelledby="library-game-name"
        onClose={event=>{if(event.target===event.currentTarget && !dialog.current?.open) onClose()}}>
        <div className="v3-game-dialog-visual">
            <GameArt sources={[details?.hero,xboxStoreArtwork(title?.landscape,1080),...gameSources(game)]} revision={revision} lazy={false}/>
            <button type="button" aria-label="Close game details" className="v3-button v3-button-secondary v3-icon-button" onClick={()=>dialog.current?.close()}><X size={20}/></button>
        </div>
        <div className="v3-game-dialog-body">
            <h2 id="library-game-name">{game.name}</h2>
            {(details?.publisher || details?.genres?.length) && <p className="v3-muted">{[details.publisher,...(details.genres ?? [])].filter(Boolean).join(' · ')}</p>}
            {copy && device && <p className="v3-hub-location"><HardDrive size={16} aria-hidden="true"/>
                {[device.name,driveLabel(device,copy.drive),copy.bytes!==undefined && storageSize(copy.bytes)].filter(Boolean).join(' · ')}</p>}
            {title?.played && <dl className="v3-hub-stats">
                {progress && <>
                    <div><dt>Achievements</dt><dd>{progress.currentAchievements} / {progress.totalAchievements}</dd>
                        <progress aria-label="Achievements unlocked" value={progress.currentAchievements} max={progress.totalAchievements}/></div>
                    <div><dt>Gamerscore</dt><dd>{progress.currentGamerscore.toLocaleString()} / {progress.totalGamerscore.toLocaleString()}</dd></div>
                </>}
                {typeof minutes==='number' && <div><dt>Time played</dt><dd>{playtimeLabel(minutes)}</dd></div>}
                <div><dt>Last played</dt><dd>{new Date(title.played.at).toLocaleDateString()}</dd></div>
            </dl>}
            <div className="v3-actions">
                {canManage && device?.powerState.trim().toLowerCase()==='on' && copy?.gameKey && copy.launchable &&
                    <ConsoleGameAction action="launch" gameKey={copy.gameKey} name={game.name} device={device} drive={driveLabel(device,copy.drive)}/>}
                {id && <Link href={{pathname:'/achievements/',query:{title:id,from:'library'}}} className="v3-button v3-button-primary"><Trophy size={16}/> Achievements</Link>}
                {getxCloudToken().token && <Link href={{pathname:'/home/',query:{search:game.name}}} className="v3-button v3-button-secondary"><Search size={16}/> Search Cloud Gaming</Link>}
                <GameCommand {...props}/>
            </div>
            {details?.description && <p className="v3-description">{details.description}</p>}
        </div>
    </dialog>
}

export default function LibraryGameCard(props:Props) {
    const {game,device,revision,location}=props
    const [open,setOpen]=useState(false)
    const copy=game.installed
    const progress=game.title?.progress
    const drive=copy && device && driveLabel(device,copy.drive)
    const complete=progress && progress.currentAchievements===progress.totalAchievements
    return <li className="v3-library-card" data-complete={complete}>
        <button className="v3-library-open" type="button" aria-label={'View '+game.name} aria-haspopup="dialog"
            onClick={event=>{event.currentTarget.focus({preventScroll:true});setOpen(true)}}>
            <span className="v3-library-cover">
                <GameArt sources={gameSources(game)} revision={revision}/>
                {game.pass && <span className="v3-library-pass">Game Pass</span>}
                {complete && <CheckCircle2 className="v3-library-complete" aria-label="Completed" size={24}/>}
            </span>
            <span className="v3-my-game-copy">
                <strong>{game.name}</strong>
                <small>{[game.owned && 'Owned',game.pcOnly && 'PC only',copy && 'Installed'+location].filter(Boolean).join(' · ')}</small>
                {copy && <small>{[drive,copy.bytes!==undefined && storageSize(copy.bytes)].filter(Boolean).join(' · ')}</small>}
                {progress ? <span className="v3-library-progress">
                    <span><Trophy size={14} aria-hidden="true"/> {progress.currentAchievements}/{progress.totalAchievements}
                        <span>{progress.currentGamerscore.toLocaleString()} G</span></span>
                    <progress aria-label="Achievements unlocked" value={progress.currentAchievements} max={progress.totalAchievements}/>
                </span> : game.title?.played && <small className="v3-library-played"><Clock3 size={13}/> {new Date(game.title.played.at).toLocaleDateString()}</small>}
            </span>
        </button>
        <GameCommand {...props}/>
        {open && <GameHub {...props} onClose={()=>setOpen(false)}/>}
    </li>
}
