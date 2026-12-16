import {useState} from 'react'
import Head from 'next/head'
import Link from 'next/link'
import {useQuery} from '@tanstack/react-query'
import {Activity, ChevronRight, ImagePlus, Images, RefreshCw, Trophy, Users} from 'lucide-react'
import AccountAction from '../components/accountaction'
import {AccountAvatar} from '../components/accountpicker'
import DashboardLayout from '../components/dashboardlayout'
import GameArt from '../components/gameart'
import XboxPresence from '../components/xboxpresence'
import useXboxProfile from '../contexts/useXboxProfile'
import useXboxFriends from '../contexts/useXboxFriends'
import useXboxPresence from '../contexts/useXboxPresence'
import {useStreamPreferences} from '../contexts/StreamPreferencesContext'
import {imageFileTypes, readLocalArtwork} from '../utils/localart'
import {useTRPCClient} from '../utils/trpc'
import {xboxStoreArtwork} from '../../shared/xboxart'
import {gamerscoreCompletion} from '../utils/achievementprogress'

export default function ProfilePage() {
    const {profile, signedIn, credentials: {uhs, token}} = useXboxProfile()
    const account = profile.data
    const client = useTRPCClient()
    const gameHistory = useQuery({
        queryKey: ['xbox-profile-achievement-games', uhs, account?.xuid],
        queryFn: ({signal}) => {
            if (!account) throw Error('Xbox profile unavailable')
            return client.achievements_get_games.query({xuid: account.xuid, token: {uhs, token}}, {signal})
        },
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
    const games = gameHistory.data?.items ?? []
    const recentGames = [...games].sort((a, b) => (b.lastUnlock ?? 0) - (a.lastUnlock ?? 0)
        || a.name.localeCompare(b.name)).slice(0, 6)
    const artwork = useQuery({
        queryKey: ['xbox-profile-achievement-artwork', uhs, account?.xuid],
        queryFn: ({signal}) => {
            if (!account) throw Error('Xbox profile unavailable')
            return client.achievements_get_artwork.query({xuid: account.xuid, token: {uhs, token}}, {signal})
        },
        enabled: Boolean(account && signedIn),
        staleTime: 5 * 60 * 1000,
        retry: false,
    })
    const artByTitle = new Map(artwork.data?.map(item => [item.titleId, item.urls]))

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
    return <DashboardLayout>
        <Head><title>StreamCloud V3 — Profile</title></Head>
        <header className="v3-page-header">
            <h1>Profile</h1>
            <button className="v3-button v3-button-secondary" disabled={!signedIn || profile.isFetching || presence.isFetching || gameHistory.isFetching || artwork.isFetching} type="button" onClick={() => {
                void profile.refetch()
                void friends.refetch()
                void gameHistory.refetch()
                void artwork.refetch()
                if (showPresence && account) void presence.refetch()
            }}>
                <RefreshCw size={16} aria-hidden="true"/> Refresh
            </button>
        </header>
        {signedIn && profile.isPending && <p role="status">Loading your Xbox profile…</p>}
        {(!signedIn || profile.isError) && <p className="v3-notice" role="alert">
            Couldn’t load your Xbox profile. {signedIn ? 'Refresh to try again.' : 'Sign in again.'}
        </p>}
        {account && <section className="v3-profile-banner" aria-label="Your Xbox profile">
            {background && <img className="v3-profile-backdrop" src={background} alt=""/>}
            <div className="v3-profile-portrait"><AccountAvatar account={{id:account.xuid,name:account.name,avatar:account.avatar}} name={account.name}/></div>
            <div className="v3-profile-identity">
                <h2>{account.name}</h2>
                {presence.data && <XboxPresence presence={presence.data}/>}
                {showPresence && presence.isError && <p className="v3-muted">Xbox activity is unavailable.</p>}
                <dl className="v3-profile-metrics">
                    {account.gamerscore !== undefined && <div><dt><Trophy size={16} aria-hidden="true"/> Gamerscore</dt><dd>{account.gamerscore.toLocaleString()}</dd></div>}
                    {friends.data && <div><dt><Users size={16} aria-hidden="true"/> Friends online</dt><dd>{friends.data.filter(friend => friend.online).length} / {friends.data.length}</dd></div>}
                </dl>
                <div className="v3-actions">
                    <Link href="/achievements/" className="v3-button v3-button-primary"><Trophy size={17} aria-hidden="true"/> Achievements</Link>
                    <Link href="/friends/" className="v3-button v3-button-secondary"><Users size={17} aria-hidden="true"/> Friends <ChevronRight size={14} aria-hidden="true"/></Link>
                </div>
            </div>
        </section>}
        {account && <section className="v3-profile-recent v3-section-spacing" aria-labelledby="v3-profile-recent-title">
            <header className="v3-profile-section-heading">
                <div><h2 id="v3-profile-recent-title">Recent achievement activity</h2><p>Games with your latest Xbox unlocks.</p></div>
                <Link href="/achievements/">All achievements <ChevronRight size={15} aria-hidden="true"/></Link>
            </header>
            {gameHistory.isPending && <p className="v3-muted" role="status">Loading your Xbox games…</p>}
            {gameHistory.isError && <p className="v3-muted" role="alert">Couldn’t load your recent Xbox games.</p>}
            {gameHistory.isSuccess && recentGames.length > 0 && <ul className="v3-profile-game-shelf">
                {recentGames.map(game => {
                    const completion = gamerscoreCompletion(game)
                    return <li key={game.titleId}>
                        <Link className="v3-profile-game-card" href={{pathname:'/achievements/',query:{title:game.titleId}}}>
                            <span className="v3-profile-game-art"><GameArt sources={[game.displayImage, ...(artByTitle.get(game.titleId) ?? [])].map(url => xboxStoreArtwork(url, 480))} revision={artwork.dataUpdatedAt}/></span>
                            <span className="v3-profile-game-copy">
                                <strong>{game.name}</strong>
                                {game.lastUnlock ? <time dateTime={new Date(game.lastUnlock).toISOString()}>{new Date(game.lastUnlock).toLocaleDateString()}</time>
                                    : <span>{game.earnedAchievements ?? 0} achievements unlocked</span>}
                                {game.currentGamerscore !== undefined && game.maxGamerscore !== undefined && game.maxGamerscore > 0 && <>
                                    <span className="v3-profile-game-progress"><span style={{width: `${Math.round(Math.max(0, completion) * 100)}%`}}/></span>
                                    <small>{game.currentGamerscore.toLocaleString()} / {game.maxGamerscore.toLocaleString()} G</small>
                                </>}
                            </span>
                        </Link>
                    </li>
                })}
            </ul>}
            {gameHistory.isSuccess && recentGames.length === 0 && <p className="v3-muted">No Xbox game achievement history yet.</p>}
        </section>}
        <div className="v3-actions v3-section-spacing">
            {process.env.NEXT_PUBLIC_BUILD_TARGET === 'android' && <>
                <Link className="v3-button v3-button-secondary" href="/captures/"><Images size={17} aria-hidden="true"/> Captures</Link>
                <Link className="v3-button v3-button-secondary" href="/activity/"><Activity size={17} aria-hidden="true"/> Activity</Link>
            </>}
            {account && <button className="v3-button v3-button-secondary" type="button" disabled={!ready} aria-expanded={editing} onClick={() => setEditing(!editing)}>
                <ImagePlus size={17} aria-hidden="true"/> Personalize profile
            </button>}
            <AccountAction/>
        </div>
        {account && editing && <section className="v3-panel v3-settings-panel v3-section-spacing" aria-label="Profile appearance">
            <label className="v3-setting">Profile background
                <input className="v3-input-file" type="file" accept={imageFileTypes} disabled={saving} onChange={event => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) void saveBackground(file)
                }}/>
            </label>
            <p className="v3-muted">Your profile background is saved in StreamCloud on this device.</p>
            {background && <div className="v3-actions"><button className="v3-button v3-button-secondary" type="button" disabled={saving} onClick={() => void saveBackground()}>Restore default background</button></div>}
            {message && <p role="status">{message}</p>}
        </section>}
    </DashboardLayout>
}
