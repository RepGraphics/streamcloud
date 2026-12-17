import {createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode} from 'react'
import Link from 'next/link'
import {Gamepad2, RefreshCw, Search, Star, Trophy, X} from 'lucide-react'
import {useAuth} from '../contexts/AuthContext'
import type {XboxFriend} from '../contexts/useXboxFriends'
import useXboxPresence from '../contexts/useXboxPresence'
import {AccountAvatar} from './accountpicker'
import XboxPresence from './xboxpresence'

const OpenFriend = createContext<((friend: XboxFriend) => void) | null>(null)

export function FriendActivityButton({friend, className, label, children}: {friend: XboxFriend; className: string; label?: string; children: ReactNode}) {
    const open = useContext(OpenFriend)
    return <button type="button" className={className} aria-label={label ?? 'Xbox activity for ' + friend.name}
        aria-haspopup="dialog" onClick={event => {
            event.currentTarget.focus({preventScroll: true})
            open?.(friend)
        }}>{children}</button>
}

export function FriendActivityScope({children}: {children: ReactNode}) {
    const {getWebToken} = useAuth()
    const {uhs} = getWebToken()
    const [selection, setSelection] = useState<{account: string; friend: XboxFriend}>()
    const open = useCallback((friend: XboxFriend) => {if (uhs) setSelection({account: uhs, friend})}, [uhs])
    const close = useCallback(() => setSelection(undefined), [])
    return <OpenFriend.Provider value={open}>
        {children}
        {selection?.account === uhs && <FriendActivityDialog friend={selection.friend} onClose={close}/>}
    </OpenFriend.Provider>
}

function FriendActivityDialog({friend, onClose}: {friend: XboxFriend; onClose: () => void}) {
    const {getxCloudToken} = useAuth()
    const dialog = useRef<HTMLDialogElement>(null)
    const presence = useXboxPresence(/^\d{1,20}$/.test(friend.id), friend.id)
    const game = presence.data?.state === 'online' ? presence.data.title : undefined
    const canSearch = Boolean(game && getxCloudToken().token)

    useEffect(() => {
        const element = dialog.current
        element?.showModal()
        return () => {if (element?.open) element.close()}
    }, [])

    const close = () => {dialog.current?.close(); onClose()}
    return <dialog className="v3-game-dialog v3-friend-sheet" ref={dialog} aria-labelledby="v3-friend-sheet-title"
        onCancel={event => {event.preventDefault(); close()}}>
        <header className="v3-friend-sheet-header" style={friend.color ? {backgroundImage: 'linear-gradient(115deg, ' + friend.color + '88, transparent 90%)'} : undefined}>
            <AccountAvatar account={{id: friend.id, name: friend.name, avatar: friend.image}} name={friend.name}/>
            <div>
                <h2 id="v3-friend-sheet-title">{friend.name}{friend.favorite && <Star className="v3-friend-star" size={17} role="img" aria-label="Favourite"/>}</h2>
                {friend.gamerscore !== undefined && <p className="v3-player-score"><Trophy size={15} aria-hidden="true"/> {friend.gamerscore.toLocaleString()} Gamerscore</p>}
            </div>
            <button type="button" className="v3-button v3-button-secondary v3-icon-button" aria-label="Close Xbox activity" onClick={close}><X size={19} aria-hidden="true"/></button>
        </header>
        {(friend.followers !== undefined || friend.following !== undefined || friend.bio) && <section className="v3-player-about" aria-label="Xbox profile">
            {friend.bio && <p>{friend.bio}</p>}
            <div>
                {friend.followers !== undefined && <span><strong>{friend.followers.toLocaleString()}</strong> Followers</span>}
                {friend.following !== undefined && <span><strong>{friend.following.toLocaleString()}</strong> Following</span>}
            </div>
        </section>}
        <section className="v3-friend-sheet-activity" aria-labelledby="v3-friend-activity-title">
            <h3 id="v3-friend-activity-title"><Gamepad2 size={18} aria-hidden="true"/> Xbox activity</h3>
            {presence.data ? <XboxPresence presence={presence.data}/> : <>
                {friend.status && <p className="v3-friend-presence" data-online={friend.online}>{friend.status}</p>}
                {presence.isFetching && <p className="v3-muted" role="status">Loading Xbox activity…</p>}
                {presence.isError && <div className="v3-friend-sheet-retry">
                    <p className="v3-muted" role="status">Couldn’t load detailed activity.</p>
                    <button type="button" className="v3-button v3-button-secondary" disabled={presence.isFetching} onClick={() => void presence.refetch()}><RefreshCw size={16} aria-hidden="true"/> Retry</button>
                </div>}
            </>}
            {canSearch && <Link className="v3-button v3-button-secondary v3-friend-cloud-link" href={{pathname: '/home/', query: {search: game}}} onClick={close}>
                <Search size={16} aria-hidden="true"/> Search Cloud Gaming
            </Link>}
        </section>
    </dialog>
}
