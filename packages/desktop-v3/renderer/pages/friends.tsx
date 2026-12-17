import {Fragment, useState} from 'react'
import Head from 'next/head'
import {ChevronRight, RefreshCw, Search, Star, UserRound, Users} from 'lucide-react'
import ArtworkImage from '../components/artworkimage'
import DashboardLayout from '../components/dashboardlayout'
import {FriendActivityButton} from '../components/friendactivity'
import {useStreamPreferences} from '../contexts/StreamPreferencesContext'
import useXboxProfile from '../contexts/useXboxProfile'
import useXboxFriends, {type XboxFriend} from '../contexts/useXboxFriends'

function Avatar({name, image, lazy}: Pick<XboxFriend, 'name' | 'image'> & {lazy?: boolean}) {
    return <span className="v3-avatar" aria-hidden="true">
        {Array.from(name)[0] ?? <UserRound size={20}/>}
        {image && <ArtworkImage source={image} key={image} lazy={lazy}/>}
    </span>
}

export default function FriendsPage() {
    const {signedIn, profile} = useXboxProfile()
    const account = profile.data
    const [search, setSearch] = useState('')
    const {preferences, savePreferences, ready, storageAvailable} = useStreamPreferences()
    const {friendsFilter: filter, friendsSort: sort} = preferences
    const friends = useXboxFriends()
    const searchTerm = search.trim().toLocaleLowerCase()
    const groupFavorites = filter === 'all' && (sort === 'xbox' || sort === 'favorites')
    const matchingSearch = (friends.data ?? []).filter(person => [person.name, person.status ?? ''].some(value => value.toLocaleLowerCase().includes(searchTerm)))
    const visible = matchingSearch.filter(person => {
        if (filter === 'favorites' && !person.favorite) return false
        if (filter === 'online' && !person.online || filter === 'offline' && person.online) return false
        return true
    }).sort((a,b) => {
        if (groupFavorites && a.favorite !== b.favorite) return Number(b.favorite)-Number(a.favorite)
        if (sort === 'xbox' && a.favorite !== b.favorite) return Number(b.favorite)-Number(a.favorite)
        if (sort === 'online' && a.online !== b.online) return Number(b.online)-Number(a.online)
        if (sort === 'favorites' && a.favorite !== b.favorite) return Number(b.favorite)-Number(a.favorite)
        if (sort === 'xbox' && a.online !== b.online) return Number(b.online)-Number(a.online)
        return (sort === 'reverse' ? -1 : 1) * a.name.localeCompare(b.name)
    })
    const onlineCount = friends.data?.filter(person => person.online).length ?? 0
    const favoriteCount = friends.data?.filter(person => person.favorite).length ?? 0
    const onlinePreview = filter === 'all' && !searchTerm ? visible.filter(person => person.online).slice(0, 6) : []
    return <DashboardLayout>
        <Head><title>StreamCloud V3 — Friends</title></Head>
        <header className="v3-page-header">
            <h1>Friends</h1>
            <button className="v3-button v3-button-secondary" type="button" disabled={friends.isFetching || !signedIn} onClick={() => {void friends.refetch();void profile.refetch()}}><RefreshCw size={16} aria-hidden="true"/> Refresh</button>
        </header>
        {account && <section className="v3-friends-overview v3-section-spacing" aria-label="Your Xbox friends overview">
            <div className="v3-friends-overview-account">
                <Avatar name={account.name} image={account.avatar}/>
                <div><p>Xbox account</p><h2>{account.name}</h2>{account.gamerscore!==undefined&&<small>{account.gamerscore.toLocaleString()} Gamerscore</small>}</div>
            </div>
            <dl>
                <div><dt>Friends</dt><dd>{friends.isSuccess ? friends.data.length.toLocaleString() : '—'}</dd></div>
                <div><dt>Online</dt><dd>{friends.isSuccess ? onlineCount.toLocaleString() : '—'}</dd></div>
                <div><dt>Favourites</dt><dd>{friends.isSuccess ? favoriteCount.toLocaleString() : '—'}</dd></div>
            </dl>
        </section>}
        <div className="v3-filters v3-section-spacing v3-browse-filters">
            <label className="v3-search"><Search size={17} aria-hidden="true"/><input className="v3-field" type="search" maxLength={100} placeholder="Search friends" aria-label="Search friends" value={search} onChange={event=>setSearch(event.target.value)}/></label>
            <div className="v3-collections v3-friend-filters" role="group" aria-label="Filter friends">
                {([
                    ['all', 'All', matchingSearch.length],
                    ['online', 'Online', matchingSearch.filter(person => person.online).length],
                    ['offline', 'Offline', matchingSearch.filter(person => !person.online).length],
                    ['favorites', 'Favourites', matchingSearch.filter(person => person.favorite).length],
                ] as const).map(([option, label, count]) => <button key={option} type="button" aria-pressed={filter === option} disabled={!ready || !friends.isSuccess} onClick={() => {
                    void savePreferences(previous => ({...previous, friendsFilter: option}))
                }}>{label}<span>{count}</span></button>)}
            </div>
            <select className="v3-field" aria-label="Sort friends" value={sort} disabled={!ready} onChange={event => {
                const friendsSort = event.target.value as typeof sort
                void savePreferences(previous => ({...previous, friendsSort}))
            }}>
                <option value="xbox">Xbox priority</option><option value="online">Online first</option><option value="favorites">Favourites first</option><option value="name">Name A–Z</option><option value="reverse">Name Z–A</option>
            </select>
            {(search || filter !== 'all') && <button type="button" className="v3-button v3-button-secondary" onClick={()=>{
                setSearch('')
                if (filter !== 'all') void savePreferences(previous => ({...previous, friendsFilter: 'all'}))
            }}>Clear filters</button>}
        </div>
        {!storageAvailable && <p className="v3-notice" role="status">Device storage is unavailable. Friends preferences apply until this window closes.</p>}
        {signedIn && friends.isPending && <p role="status">Loading Xbox friends…</p>}
        {(!signedIn || friends.isError) && <p className="v3-notice v3-section-spacing" role="alert">Couldn’t load Xbox friends. {signedIn ? 'Refresh to try again.' : 'Sign in again.'}</p>}
        {friends.isSuccess && onlinePreview.length > 0 && <section className="v3-online-friends v3-section-spacing" aria-labelledby="v3-online-friends-title">
            <header><h2 id="v3-online-friends-title">Online now</h2></header>
            <ul>{onlinePreview.map(person=><li key={person.id}>
                <FriendActivityButton friend={person} className="v3-friend-tile">
                    <Avatar name={person.name} image={person.image} lazy/>
                    <span className="v3-friend-card-copy"><strong title={person.name}>{person.name}</strong><small className="v3-friend-presence" data-online="true">{person.status || 'Online'}</small></span>
                    <ChevronRight size={17} aria-hidden="true"/>
                </FriendActivityButton>
            </li>)}</ul>
        </section>}
        {friends.isSuccess && <p className="v3-browse-count" role="status">{visible.length} of {friends.data.length} friends</p>}
        {friends.isSuccess && visible.length === 0 && <section className="v3-panel v3-empty v3-section-spacing"><Users size={30} aria-hidden="true"/><h2>{searchTerm || filter!=='all' ? 'No matching friends' : 'No friends to show'}</h2></section>}
        {visible.length > 0 && <ul className="v3-people v3-friend-grid v3-section-spacing" aria-label="Xbox friends">
            {visible.map((person, index) => <Fragment key={person.id}>
                {groupFavorites && person.favorite && (index === 0 || !visible[index - 1].favorite) && <li className="v3-people-group-heading" key="favorites-heading"><h2>Favourites</h2><span>{visible.filter(friend => friend.favorite).length}</span></li>}
                {groupFavorites && !person.favorite && (index === 0 || visible[index - 1].favorite) && <li className="v3-people-group-heading" key="friends-heading"><h2>Other friends</h2><span>{visible.filter(friend => !friend.favorite).length}</span></li>}
                <li key={person.id} data-online={person.online} data-favorite={person.favorite}>
                    <FriendActivityButton friend={person} className="v3-friend-tile">
                        <Avatar name={person.name} image={person.image} lazy/>
                        <span className="v3-friend-card-copy">
                            <strong title={person.name}>{person.name}{person.favorite && <Star size={13} aria-hidden="true" className="v3-friend-star"/>}</strong>
                            <small className="v3-friend-presence" data-online={person.online}>{person.status || (person.online ? 'Online' : 'Offline')}</small>
                        </span>
                        <ChevronRight size={17} aria-hidden="true"/>
                    </FriendActivityButton>
                </li>
            </Fragment>)}
        </ul>}
    </DashboardLayout>
}
