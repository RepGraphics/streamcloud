import {useEffect, useState} from 'react'
import Head from 'next/head'
import Link from 'next/link'
import {useRouter} from 'next/router'
import {useInfiniteQuery} from '@tanstack/react-query'
import {ArrowLeft, BadgeCheck, ChevronRight, LockKeyhole, Medal, RefreshCw, Search, Trophy} from 'lucide-react'
import DashboardLayout from '../components/dashboardlayout'
import GameArt from '../components/gameart'
import {useStreamPreferences} from '../contexts/StreamPreferencesContext'
import useXboxProfile from '../contexts/useXboxProfile'
import useXboxTitleHistory from '../contexts/useXboxTitleHistory'
import {useAuth} from '../contexts/AuthContext'
import {useTRPCClient} from '../utils/trpc'
import {xboxStoreArtwork} from '../../shared/xboxart'
import {achievementGameProgress, gamerscoreCompletion, loadedAchievementItems, nextAchievementPage} from '../utils/achievementprogress'

type Account = ReturnType<typeof useXboxProfile>['credentials'] & {xuid: string}

function Refresh({pending, refresh}: {pending: boolean; refresh: () => void}) {
    return <button type="button" onClick={refresh} disabled={pending} className="v3-button v3-button-secondary">
        <RefreshCw size={16} aria-hidden="true"/> Refresh
    </button>
}

function RetryRemaining({pending, retry}: {pending: boolean; retry: () => void}) {
    return <button type="button" onClick={retry} disabled={pending} className="v3-button v3-button-secondary v3-achievement-retry">
        {pending ? 'Retrying…' : 'Retry remaining history'}
    </button>
}

function Games({account,gamerscore,search,onSearch}: {account: Account;gamerscore?: number;search: string;onSearch: (value: string)=>void}) {
    const client = useTRPCClient()
    const {xuid, ...token} = account
    const {preferences, savePreferences, ready, storageAvailable} = useStreamPreferences()
    const {achievementGamesSort: sort, achievementGamesFilter: progress} = preferences
    const query = useInfiniteQuery({
        queryKey: ['xbox-achievements', token.uhs, xuid],
        queryFn: ({pageParam, signal}) => client.achievements_get_games.query({xuid, token, continuationToken: pageParam}, {signal}),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: nextAchievementPage,
        staleTime: 60 * 1000,
        retry: false,
    })
    useEffect(() => {
        if (query.hasNextPage && !query.isFetchingNextPage && !query.isFetchNextPageError) {
            void query.fetchNextPage({cancelRefetch: false})
        }
    }, [query.fetchNextPage, query.hasNextPage, query.isFetchingNextPage, query.isFetchNextPageError])
    const artwork = useXboxTitleHistory(xuid)
    const artByTitle = new Map(artwork.data?.map(item => [item.titleId, item]))
    const allGames = loadedAchievementItems(query.data?.pages, game => game.titleId)
    const term = search.trim().toLocaleLowerCase()
    const games = allGames.filter(game => game.name.toLocaleLowerCase().includes(term)
        && (progress === 'all' || achievementGameProgress(game) === progress))
    if(sort!=='default')games.sort((a,b)=>{
        const name=a.name.localeCompare(b.name)
        if(sort==='recent')return (b.lastUnlock??0)-(a.lastUnlock??0)||name
        if(sort==='score')return (b.currentGamerscore??-1)-(a.currentGamerscore??-1)||name
        if(sort==='completion')return gamerscoreCompletion(b)-gamerscoreCompletion(a)||name
        return name
    })
    const spotlight = [...games].sort((a,b) => {
        const progressA = achievementGameProgress(a) === 'started' ? 1 : 0
        const progressB = achievementGameProgress(b) === 'started' ? 1 : 0
        return progressB - progressA || (b.lastUnlock ?? 0) - (a.lastUnlock ?? 0) || gamerscoreCompletion(b) - gamerscoreCompletion(a)
    })[0]
    const unlockedCount = allGames.reduce((total, game) => total + (game.earnedAchievements ?? 0), 0)
    const completeCount = allGames.filter(game => achievementGameProgress(game) === 'complete').length
    const partial = query.hasNextPage || query.isFetchNextPageError
    const spotlightArt = spotlight && artByTitle.get(spotlight.titleId)
    const refresh=()=>{void query.refetch();void artwork.refetch()}

    return <>
        <header className="v3-page-header">
            <div><h1>Achievements</h1><p>Your Xbox progress, games and unlocks.</p></div>
            <Refresh pending={query.isFetching || artwork.isFetching} refresh={refresh}/>
        </header>
        {query.data && allGames.length > 0 && <section className="v3-achievement-summary" aria-label="Xbox achievement summary">
            <article><Medal aria-hidden="true"/><span>Total Gamerscore</span><strong>{gamerscore?.toLocaleString() ?? '—'}</strong></article>
            <article>
                <Trophy aria-hidden="true"/>
                <span>Achievements unlocked</span>
                <strong>{unlockedCount.toLocaleString()}{partial || allGames.some(game => game.earnedAchievements === undefined) ? '+' : ''}</strong>
                <small>{query.isFetchNextPageError ? 'Game history is incomplete.' : query.hasNextPage ? 'Loading full game history…' : `Across ${allGames.length.toLocaleString()} games`}</small>
            </article>
            <article>
                <BadgeCheck aria-hidden="true"/>
                <span>Full Gamerscore</span>
                <strong>{completeCount.toLocaleString()}{partial ? '+' : ''}</strong>
                <small>{completeCount === 1 ? 'Game' : 'Games'} with all points earned</small>
            </article>
        </section>}
        {query.data && spotlight && <section className="v3-library-feature v3-achievement-feature" aria-label="Continue your achievement progress">
            <GameArt sources={[spotlightArt?.landscape, spotlight.displayImage, ...(spotlightArt?.urls ?? [])].map(url => xboxStoreArtwork(url, 1080))} lazy={false} revision={artwork.dataUpdatedAt}/>
            <div className="v3-library-feature-body">
                <p className="v3-library-feature-context">{achievementGameProgress(spotlight) === 'started' ? 'Continue your achievement hunt' : 'Explore your achievement history'}</p>
                <h2>{spotlight.name}</h2>
                {spotlight.currentGamerscore !== undefined && spotlight.maxGamerscore !== undefined && <p>{spotlight.currentGamerscore} of {spotlight.maxGamerscore} G earned</p>}
                <div className="v3-actions">
                    <Link className="v3-button v3-button-primary" href={{pathname: '/achievements/', query: {title: spotlight.titleId}}} shallow>View achievements</Link>
                </div>
            </div>
        </section>}
        {(query.data || query.isFetching) && <div className="v3-filters v3-browse-filters v3-section-spacing">
            <label className="v3-search">
                <Search size={17} aria-hidden="true"/>
                <input className="v3-field" type="search" aria-label="Search games" placeholder="Search games" value={search} onChange={event => onSearch(event.target.value)} maxLength={100}/>
            </label>
            <select className="v3-field" aria-label="Filter achievement games" value={progress} disabled={!ready} onChange={event => {
                const achievementGamesFilter = event.target.value as typeof progress
                void savePreferences(previous => ({...previous, achievementGamesFilter}))
            }}>
                <option value="all">All progress</option><option value="not-started">No unlocks</option><option value="started">In progress</option><option value="complete">Gamerscore complete</option>
            </select>
            <select className="v3-field" aria-label="Sort achievement games" value={sort} disabled={!ready} onChange={event => {
                const achievementGamesSort = event.target.value as typeof sort
                void savePreferences(previous => ({...previous, achievementGamesSort}))
            }}>
                <option value="default">Xbox order</option><option value="name">Title A–Z</option><option value="recent">Last unlock</option><option value="score">Gamerscore earned</option><option value="completion">Gamerscore completion</option>
            </select>
            {(search || progress !== 'all') && <button type="button" className="v3-button v3-button-secondary" onClick={()=>{
                onSearch('')
                if (progress !== 'all') void savePreferences(previous => ({...previous, achievementGamesFilter: 'all'}))
            }}>Clear filters</button>}
        </div>}
        {!storageAvailable && <p className="v3-notice" role="status">Device storage is unavailable. Achievement preferences apply until this window closes.</p>}
        {query.isPending && <p role="status">Loading Xbox achievements…</p>}
        {query.isError && !query.isFetchNextPageError && <p className="v3-notice" role="alert">{query.data ? 'Couldn’t refresh Xbox achievements; showing saved results.' : 'Couldn’t load Xbox achievements. Try again.'}</p>}
        {query.isFetchingNextPage && <p role="status" className="v3-browse-count">Loading remaining game history… {allGames.length} games loaded</p>}
        {query.isFetchNextPageError && <div className="v3-notice" role="alert">Couldn’t load the rest of your game history. The results below are partial. <RetryRemaining pending={query.isFetchingNextPage} retry={() => void query.fetchNextPage()}/></div>}
        {query.data && allGames.length>0&&<p role="status" className="v3-browse-count">{games.length} of {allGames.length} games{query.hasNextPage ? ' loaded so far' : ''}</p>}
        {query.data && games.length === 0 && (!query.hasNextPage || query.isFetchNextPageError) && <p className="v3-notice">{search.trim() || progress!=='all' ? 'No matching games in the retrieved history.' : 'No games with achievement history yet.'}</p>}
        <ul className="v3-achievement-grid v3-achievement-game-grid">
            {games.map(game => {
                const art = artByTitle.get(game.titleId)
                const sources = [game.displayImage, ...(art?.urls ?? []), art?.landscape]
                const images = sources.map(url => xboxStoreArtwork(url, 112))
                const max = game.maxGamerscore
                const score = game.currentGamerscore
                const completion = gamerscoreCompletion(game)
                const percent = score === undefined || !max ? undefined : Math.min(100, Math.floor(score * 100 / max))
                return <li key={game.titleId}>
                    <Link className="v3-achievement-tile v3-achievement-game-tile v3-panel" data-complete={completion === 1 || undefined} href={{pathname: '/achievements/', query: {title: game.titleId}}} shallow>
                        <span className="v3-achievement-icon" aria-hidden="true"><GameArt sources={images} revision={artwork.dataUpdatedAt}/></span>
                        <div className="v3-achievement-copy">
                            <h2>{game.name}</h2>
                            <div className="v3-achievement-game-meta">
                                {score !== undefined && max !== undefined && max > 0 && <span>{score.toLocaleString()} / {max.toLocaleString()} G</span>}
                                {game.earnedAchievements !== undefined && <span><Trophy size={13} aria-hidden="true"/> {game.earnedAchievements.toLocaleString()} unlocked</span>}
                                {percent !== undefined && <strong title="Gamerscore completion">{percent}%</strong>}
                            </div>
                            {completion >= 0 && <progress className="v3-achievement-game-bar" value={completion} aria-label="Gamerscore progress"/>}
                        </div>
                        <ChevronRight size={18} aria-hidden="true"/>
                    </Link>
                </li>
            })}
        </ul>
    </>
}

function GameAchievements({account, title, fromProfile,fromLibrary}: {account: Account; title: string; fromProfile: boolean;fromLibrary:boolean}) {
    const client = useTRPCClient()
    const {getxCloudToken} = useAuth()
    const artwork = useXboxTitleHistory(account.xuid)
    const game = artwork.data?.find(item => item.titleId === title)
    const [search,setSearch] = useState('')
    const {preferences, savePreferences, ready, storageAvailable} = useStreamPreferences()
    const {achievementsFilter: filter, achievementsSort: sort} = preferences
    const {xuid, ...token} = account
    const orderBy = sort === 'recent' ? 'UnlockTime' as const : undefined
    const query = useInfiniteQuery({
        queryKey: ['xbox-achievements', token.uhs, xuid, title, orderBy],
        queryFn: ({pageParam, signal}) => client.achievements_get_title.query({xuid, token, titleId: title, continuationToken: pageParam, orderBy}, {signal}),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: nextAchievementPage,
        staleTime: 60 * 1000,
        retry: false,
    })
    useEffect(() => {
        if (query.hasNextPage && !query.isFetchingNextPage && !query.isFetchNextPageError) {
            void query.fetchNextPage({cancelRefetch: false})
        }
    }, [query.fetchNextPage, query.hasNextPage, query.isFetchingNextPage, query.isFetchNextPageError])
    const items = loadedAchievementItems(query.data?.pages, item => item.id)
    const term=search.trim().toLocaleLowerCase()
    const visible = items.filter(item => (filter === 'all' || item.unlocked === (filter === 'unlocked'))
        && [item.name, item.description ?? ''].some(text => text.toLocaleLowerCase().includes(term)))
    if(sort!=='default')visible.sort((a,b)=>(sort==='points'?(b.gamerscore??-1)-(a.gamerscore??-1):sort==='recent'?(b.unlockedAt??0)-(a.unlockedAt??0):0)||a.name.localeCompare(b.name))
    const name = game?.played?.name || items.find(item => item.game)?.game
    const unlocked = items.filter(item => item.unlocked).length

    return <>
        <Link className="v3-achievement-back" href={fromLibrary ? '/my-games/' : fromProfile ? '/profile/' : '/achievements/'} shallow={!fromProfile && !fromLibrary}><ArrowLeft size={17} aria-hidden="true"/> {fromLibrary ? 'Back to My Games' : fromProfile ? 'Back to profile' : 'All achievements'}</Link>
        <header className="v3-page-header v3-game-progress">
            {game && <GameArt sources={[game.landscape, ...game.urls].map(url => xboxStoreArtwork(url, 1080))} lazy={false} revision={artwork.dataUpdatedAt}/>}
            <div><h1>{name || 'Game achievements'}</h1>
                {items.length > 0 && <p>{unlocked} of {items.length} achievements unlocked{query.hasNextPage ? ' so far' : ''}</p>}
                {items.length > 0 && !query.hasNextPage && <progress className="v3-achievement-game-bar" value={unlocked} max={items.length} aria-label="Achievements unlocked"/>}
            </div>
            <div className="v3-actions">
                {name && getxCloudToken().token && <Link className="v3-button v3-button-primary" href={{pathname:'/home/', query:{search:name}}}>
                    <Search size={16} aria-hidden="true"/> Search Cloud Gaming
                </Link>}
                <Refresh pending={query.isFetching || artwork.isFetching} refresh={() => {void query.refetch(); void artwork.refetch()}}/>
            </div>
        </header>
        {items.length > 0 && <div className="v3-collections v3-section-spacing" role="group" aria-label="Filter achievements">
            {(['all', 'unlocked', 'locked'] as const).map(option => <button key={option} type="button" aria-pressed={filter === option} disabled={!ready} onClick={() => {
                void savePreferences(previous => ({...previous, achievementsFilter: option}))
            }}>
                {option.charAt(0).toUpperCase() + option.slice(1)}
            </button>)}
        </div>}
        {items.length>0&&<div className="v3-filters v3-browse-filters v3-section-spacing">
            <label className="v3-search"><Search size={17} aria-hidden="true"/>
                <input className="v3-field" type="search" aria-label="Search achievements" placeholder="Search achievements" value={search} onChange={event=>setSearch(event.target.value)} maxLength={100}/>
            </label>
            <select className="v3-field" aria-label="Sort achievements" value={sort} disabled={!ready} onChange={event => {
                const achievementsSort = event.target.value as typeof sort
                void savePreferences(previous => ({...previous, achievementsSort}))
            }}>
                <option value="default">Xbox order</option><option value="recent">Recently unlocked</option><option value="name">Name A–Z</option><option value="points">Gamerscore</option>
            </select>
            {(search || filter !== 'all') && <button type="button" className="v3-button v3-button-secondary" onClick={()=>{
                setSearch('')
                if (filter !== 'all') void savePreferences(previous => ({...previous, achievementsFilter: 'all'}))
            }}>Clear filters</button>}
        </div>}
        {!storageAvailable && <p className="v3-notice" role="status">Device storage is unavailable. Achievement preferences apply until this window closes.</p>}
        {query.isPending && <p role="status">Loading game achievements…</p>}
        {query.isError && !query.isFetchNextPageError && <p className="v3-notice" role="alert">{query.data ? 'Couldn’t refresh this game’s achievements; showing saved results.' : 'Couldn’t load this game’s achievements. Try again.'}</p>}
        {query.isFetchingNextPage && <p role="status" className="v3-browse-count">Loading remaining achievements… {items.length} loaded</p>}
        {query.isFetchNextPageError && <div className="v3-notice" role="alert">Couldn’t load the rest of this game’s achievements. The results below are partial. <RetryRemaining pending={query.isFetchingNextPage} retry={() => void query.fetchNextPage()}/></div>}
        {query.data && items.length > 0 && (term || filter !== 'all') && <p role="status" className="v3-browse-count">{visible.length} of {items.length} achievements{query.hasNextPage ? ' loaded so far' : ''}</p>}
        {query.data && visible.length === 0 && (!query.hasNextPage || query.isFetchNextPageError) && <p className="v3-notice">No matching achievements in the retrieved history.</p>}
        <ul className="v3-achievement-grid">
            {visible.map(item => <li className="v3-achievement-tile v3-achievement-unlock-tile v3-panel" key={item.id}>
                <span className="v3-achievement-icon" aria-hidden="true">{item.unlocked ? <Trophy size={22}/> : <LockKeyhole size={22}/>}</span>
                <div className="v3-achievement-copy">
                    <h2>{item.name}</h2>
                    {item.description && <p>{item.description}</p>}
                    <p className={item.unlocked ? 'v3-achievement-unlocked' : undefined}>
                        {item.unlocked ? item.unlockedAt ? 'Unlocked ' + new Date(item.unlockedAt).toLocaleDateString() : 'Unlocked' : 'Locked'}
                        {item.gamerscore !== undefined ? ' · ' + item.gamerscore + ' G' : ''}
                    </p>
                </div>
            </li>)}
        </ul>
    </>
}

export default function AchievementsPage() {
    const {credentials, signedIn, profile} = useXboxProfile()
    const [search,setSearch] = useState('')
    const router = useRouter()
    const title = typeof router.query.title === 'string' && /^\d{1,10}$/.test(router.query.title) ? router.query.title : undefined
    const fromProfile = router.query.from === 'profile'
    const fromLibrary = router.query.from === 'library'
    const account = profile.data ? {...credentials, xuid: profile.data.xuid} : undefined

    return <DashboardLayout onBack={()=>{
        if (!title) return false
        if (fromLibrary) void router.replace('/my-games/')
        else if (fromProfile) void router.replace('/profile/')
        else void router.replace('/achievements/', undefined, {shallow: true})
        return true
    }}>
        <Head><title>StreamCloud V3 — Achievements</title></Head>
        {account ? (title ? <GameAchievements key={title} account={account} title={title} fromProfile={fromProfile} fromLibrary={fromLibrary}/> : <Games account={account} gamerscore={profile.data?.gamerscore} search={search} onSearch={setSearch}/>) : <>
            <header className="v3-page-header"><h1>Achievements</h1>
                {signedIn && <Refresh pending={profile.isFetching} refresh={() => void profile.refetch()}/>}
            </header>
            {signedIn && profile.isPending && <p role="status">Loading your Xbox profile…</p>}
            {(!signedIn || profile.isError) && <p role="alert" className="v3-notice">Couldn’t load your Xbox profile. {signedIn ? 'Refresh to try again.' : 'Sign in again.'}</p>}
        </>}
    </DashboardLayout>
}
