import {useEffect, useRef, useState} from 'react'
import Head from 'next/head'
import Link from 'next/link'
import {useInfiniteQuery} from '@tanstack/react-query'
import {Activity, ChevronLeft, ChevronRight, ImagePlus, Images, RefreshCw, Trophy, Users} from 'lucide-react'
import AccountAction from '../components/accountaction'
import {AccountAvatar} from '../components/accountpicker'
import DashboardLayout from '../components/dashboardlayout'
import GameArt from '../components/gameart'
import XboxPresence from '../components/xboxpresence'
import useXboxProfile from '../contexts/useXboxProfile'
import useXboxPlaytime from '../contexts/useXboxPlaytime'
import {playtimeLabel} from '../utils/mygames'
import useXboxFriends from '../contexts/useXboxFriends'
import useXboxPresence from '../contexts/useXboxPresence'
import useXboxTitleHistory, {type XboxTitle} from '../contexts/useXboxTitleHistory'
import {useStreamPreferences} from '../contexts/StreamPreferencesContext'
import {imageFileTypes, readLocalArtwork} from '../utils/localart'
import {useTRPCClient} from '../utils/trpc'
import {xboxStoreArtwork} from '../../shared/xboxart'
import {achievementGameProgress, gamerscoreCompletion, loadedAchievementItems, nextAchievementPage} from '../utils/achievementprogress'

const gameViews = [
    {id: 'recent', label: 'Latest unlocks', empty: 'No dated unlocks in the loaded history.'},
    {id: 'started', label: 'In progress', empty: 'No games in progress in the loaded history.'},
    {id: 'complete', label: 'Gamerscore complete', empty: 'No games with full Gamerscore in the loaded history.'},
] as const
const shelfPageSize = 6

function recentlyPlayed(titles: XboxTitle[] = []) {
    const games = titles.flatMap(({titleId, played, urls, landscape}) =>
        played ? [{titleId, ...played, urls, landscape}] : [])
    games.sort((a, b) => b.at - a.at)
    const seen = new Set<string>()
    return games.filter(game => {
        if (seen.has(game.titleId)) return false
        seen.add(game.titleId)
        return true
    }).slice(0, 12)
}

function RecentlyPlayed({games, revision,minutes}: {games: ReturnType<typeof recentlyPlayed>; revision: number;minutes?:Record<string,number>}) {
    const rail = useRef<HTMLUListElement>(null)
    const [previous, setPrevious] = useState(false)
    const [next, setNext] = useState(false)
    useEffect(() => {
        const list = rail.current
        if (!list) return
        const update = () => {
            setPrevious(list.scrollLeft > 1)
            setNext(list.scrollLeft + list.clientWidth < list.scrollWidth - 1)
        }
        const observer = new ResizeObserver(update)
        observer.observe(list)
        list.addEventListener('scroll', update)
        update()
        return () => {
            observer.disconnect()
            list.removeEventListener('scroll', update)
        }
    }, [games.length])
    const move = (direction: number) => {
        const list = rail.current
        if (list) list.scrollBy({left: direction * list.clientWidth * .8})
    }
    return <section className="v3-home-recent v3-profile-played" aria-labelledby="v3-played-title">
        <header>
            <h2 id="v3-played-title">Recently played</h2>
            {(previous || next) && <div className="v3-actions">
                <button type="button" className="v3-button v3-button-secondary v3-icon-button" aria-label="Previous games" disabled={!previous} onClick={() => move(-1)}><ChevronLeft size={18}/></button>
                <button type="button" className="v3-button v3-button-secondary v3-icon-button" aria-label="Next games" disabled={!next} onClick={() => move(1)}><ChevronRight size={18}/></button>
            </div>}
        </header>
        <ul className="v3-home-recent-rail" ref={rail}>
            {games.map(game => <li key={game.titleId}>
                <Link className="v3-home-recent-card" href={{pathname:'/achievements/',query:{title:game.titleId, from:'profile'}}}>
                    <span className="v3-home-recent-art"><GameArt sources={[game.landscape, ...game.urls].map(url => xboxStoreArtwork(url, 640))} revision={revision}/></span>
                    <span className="v3-home-recent-copy">
                        <strong>{game.name}</strong>
                        <small>Played <time dateTime={new Date(game.at).toISOString()}>{new Date(game.at).toLocaleDateString()}</time>
                            {minutes?.[game.titleId]!==undefined && ' · '+playtimeLabel(minutes[game.titleId])+' total'}</small>
                    </span>
                    <Trophy size={16} aria-label="Achievements"/>
                </Link>
            </li>)}
        </ul>
    </section>
}

export default function ProfilePage() {
    const {profile, signedIn, credentials: {uhs, token}} = useXboxProfile()
    const account = profile.data
    const client = useTRPCClient()
    const gameHistory = useInfiniteQuery({
        queryKey: ['xbox-achievements', uhs, account?.xuid],
        queryFn: ({pageParam, signal}) => {
            if (!account) throw Error('Xbox profile unavailable')
            return client.achievements_get_games.query({xuid: account.xuid, token: {uhs, token}, continuationToken: pageParam}, {signal})
        },
        initialPageParam: undefined as string | undefined,
        getNextPageParam: nextAchievementPage,
        enabled: Boolean(account && signedIn),
        staleTime: 60_000,
        retry: false,
    })
    const showPresence = process.env.NEXT_PUBLIC_BUILD_TARGET === 'electron' || process.env.NEXT_PUBLIC_BUILD_TARGET === 'android'
    const presence = useXboxPresence(Boolean(account))
    const friends = useXboxFriends()
    const {preferences, savePreferences, ready} = useStreamPreferences()
    const background = preferences.profileAppearances.find(entry => entry.account === uhs)?.image
    const [editing, setEditing] = useState(false)
    const [saving, setSaving] = useState(false)
    const [message, setMessage] = useState('')
    const [view, setView] = useState<typeof gameViews[number]['id']>('recent')
    const [visibleCount, setVisibleCount] = useState(shelfPageSize)
    const games = loadedAchievementItems(gameHistory.data?.pages, game => game.titleId)
        .filter(game => view === 'recent' ? game.lastUnlock !== undefined : achievementGameProgress(game) === view)
        .sort((a, b) => (b.lastUnlock ?? 0) - (a.lastUnlock ?? 0) || a.name.localeCompare(b.name))
    const onlineFriends = friends.data?.filter(friend => friend.online).length
    const artwork = useXboxTitleHistory(account?.xuid)
    const played = recentlyPlayed(artwork.data)
    const playtime=useXboxPlaytime(account?.xuid,played.map(game=>game.titleId))
    const hero = xboxStoreArtwork(played[0]?.landscape, 1440)
    const artByTitle = new Map(artwork.data?.map(item => [item.titleId, item]))
    const refresh = <button className="v3-button v3-button-secondary" disabled={!signedIn || profile.isFetching || friends.isFetching || presence.isFetching || gameHistory.isFetching || artwork.isFetching}
        type="button" onClick={() => {
            void profile.refetch()
            void friends.refetch()
            if (account) {
                void gameHistory.refetch()
                void artwork.refetch()
                if (played.length) void playtime.refetch()
                if (showPresence) void presence.refetch()
            }
        }}><RefreshCw size={16} aria-hidden="true"/> Refresh</button>

    async function saveBackground(file?: File) {
        setSaving(true)
        setMessage('')
        try {
            const image = file ? await readLocalArtwork(file, 1240, 620) : undefined
            const saved = await savePreferences(previous => {
                const keep = previous.profileAppearances.filter(entry => entry.account !== uhs)
                return {...previous, profileAppearances: image ? [{account: uhs, image}, ...keep] : keep}
            })
            setMessage(saved ? (image ? 'Profile background saved.' : 'Default background restored.') : 'Couldn’t save the profile background.')
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Couldn’t open the image.')
        } finally {
            setSaving(false)
        }
    }
    return <DashboardLayout onBack={() => {
        if (!editing) return false
        setEditing(false)
        return true
    }}>
        <Head><title>StreamCloud V3 — Profile</title></Head>
        {!account && <header className="v3-page-header"><h1>Profile</h1>{refresh}</header>}
        {signedIn && profile.isPending && <p role="status">Loading your Xbox profile…</p>}
        {(!signedIn || profile.isError) && <p className="v3-notice" role="alert">
            Couldn’t load your Xbox profile. {signedIn ? 'Refresh to try again.' : 'Sign in again.'}
        </p>}
        {account && <section className="v3-profile-banner" aria-label="Your Xbox profile">
            {background ? <img className="v3-profile-backdrop" src={background} alt=""/> :
                hero && <GameArt sources={[hero]} lazy={false} revision={artwork.dataUpdatedAt}/>}
            <div className="v3-profile-portrait"><AccountAvatar account={{id:account.xuid,name:account.name,avatar:account.avatar}} name={account.name}/></div>
            <div className="v3-profile-identity">
                <h1>{account.name}</h1>
                {presence.data && <XboxPresence presence={presence.data}/>}
                {showPresence && presence.isError && <p className="v3-muted">Xbox activity is unavailable.</p>}
                <dl className="v3-profile-metrics">
                    {account.gamerscore !== undefined && <div><dt><Trophy size={16} aria-hidden="true"/> Gamerscore</dt><dd>{account.gamerscore.toLocaleString()}</dd></div>}
                    {friends.data && <div><dt><Users size={16} aria-hidden="true"/> Friends</dt><dd>{friends.data.length.toLocaleString()} <small>{onlineFriends?.toLocaleString()} online</small></dd></div>}
                </dl>
                <div className="v3-actions">
                    <Link href="/achievements/" className="v3-button v3-button-primary"><Trophy size={17} aria-hidden="true"/> Achievements</Link>
                    <Link href="/friends/" className="v3-button v3-button-secondary"><Users size={17} aria-hidden="true"/> Friends <ChevronRight size={14} aria-hidden="true"/></Link>
                </div>
            </div>
            <div className="v3-profile-actions">
                <button className="v3-button v3-button-secondary" type="button" disabled={!ready} aria-expanded={editing}
                    aria-controls="v3-profile-appearance" onClick={() => setEditing(!editing)}>
                    <ImagePlus size={17} aria-hidden="true"/> Personalize profile
                </button>
                {refresh}
                <AccountAction/>
            </div>
        </section>}
        {account && <section hidden={!editing} id="v3-profile-appearance" className="v3-panel v3-settings-panel v3-section-spacing" aria-label="Profile appearance">
            <label className="v3-setting">Profile background
                <input className="v3-input-file" type="file" accept={imageFileTypes} disabled={saving} onChange={event => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) void saveBackground(file)
                }}/>
            </label>
            <p className="v3-muted">By default, your profile uses artwork from your last game when available. A custom background stays on this device.</p>
            {background && <div className="v3-actions"><button className="v3-button v3-button-secondary" type="button" disabled={saving} onClick={() => void saveBackground()}>Restore default background</button></div>}
            {message && <p role="status">{message}</p>}
        </section>}
        {process.env.NEXT_PUBLIC_BUILD_TARGET === 'android' && <div className="v3-actions v3-section-spacing">
            <Link className="v3-button v3-button-secondary" href="/captures/"><Images size={17} aria-hidden="true"/> Captures</Link>
            <Link className="v3-button v3-button-secondary" href="/activity/"><Activity size={17} aria-hidden="true"/> Activity</Link>
        </div>}
        {account && played.length > 0 && <RecentlyPlayed games={played} revision={artwork.dataUpdatedAt} minutes={playtime.data}/>}
        {account && artwork.isError && <p className="v3-muted v3-section-spacing" role="status">Couldn’t update recently played games. Select Refresh to try again.</p>}
        {account && <section className="v3-profile-recent v3-section-spacing" aria-labelledby="v3-profile-recent-title">
            <h2 id="v3-profile-recent-title">Achievement activity</h2>
            <div className="v3-collections v3-profile-game-views" role="group" aria-label="Filter profile games">
                {gameViews.map(({id, label}) => <button key={id} type="button" aria-pressed={view === id} onClick={() => {
                    setView(id)
                    setVisibleCount(shelfPageSize)
                }}>{label}</button>)}
            </div>
            {gameHistory.isPending && <p className="v3-muted" role="status">Loading your Xbox games…</p>}
            {gameHistory.isError && !gameHistory.isFetchNextPageError && <p className="v3-muted" role="alert">Couldn’t refresh your Xbox game history.</p>}
            {games.length > 0 && <ul className="v3-profile-game-shelf">
                {games.slice(0, visibleCount).map(game => {
                    const completion = gamerscoreCompletion(game)
                    const art = artByTitle.get(game.titleId)
                    return <li key={game.titleId}>
                        <Link className="v3-profile-game-card" href={{pathname:'/achievements/',query:{title:game.titleId, from:'profile'}}}>
                            <span className="v3-profile-game-art"><GameArt sources={[art?.landscape, game.displayImage, ...(art?.urls ?? [])].map(url => xboxStoreArtwork(url, 480))} revision={artwork.dataUpdatedAt}/></span>
                            <span className="v3-profile-game-copy">
                                <strong>{game.name}</strong>
                                {view === 'recent' && game.lastUnlock && <time dateTime={new Date(game.lastUnlock).toISOString()}>{new Date(game.lastUnlock).toLocaleDateString()}</time>}
                                {completion >= 0 && <>
                                    <small>{game.currentGamerscore?.toLocaleString()} / {game.maxGamerscore?.toLocaleString()} G</small>
                                    <progress className="v3-achievement-game-bar" value={completion} aria-label="Gamerscore progress"/>
                                </>}
                            </span>
                        </Link>
                    </li>
                })}
            </ul>}
            {gameHistory.data && games.length === 0 && <p className="v3-muted">{gameViews.find(option => option.id === view)?.empty}</p>}
            {gameHistory.isFetchNextPageError && <p role="alert">Couldn’t load more Xbox games.</p>}
            {(gameHistory.hasNextPage || games.length > visibleCount) && <button type="button" className="v3-button v3-button-secondary v3-achievement-retry"
                disabled={gameHistory.isFetching} onClick={() => {
                    if (games.length >= visibleCount) setVisibleCount(count => count + shelfPageSize)
                    if (games.length <= visibleCount) void gameHistory.fetchNextPage()
                }}>{gameHistory.isFetchingNextPage ? 'Loading games…' : 'Show more games'}</button>}
        </section>}
        {!account && <div className="v3-actions v3-section-spacing"><AccountAction/></div>}
    </DashboardLayout>
}
