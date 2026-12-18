import {useMemo, useState, type MouseEventHandler} from 'react'
import Link from 'next/link'
import {Activity, Cloud, Gamepad2, House, Images, Library, PanelTop, Settings2, Trophy, UserRound, Users} from 'lucide-react'
import {useRouter} from 'next/router'
import {useAuth} from '../contexts/AuthContext'
import useXboxFriends from '../contexts/useXboxFriends'
import {AccountAvatar} from './accountpicker'
import AccountAction from './accountaction'
import {FriendActivityButton} from './friendactivity'

const groups = [
    {label: 'Play', pages: [
        {path: '/home', label: 'Home', Icon: House},
        {path: '/my-games', label: 'My Games', Icon: Library},
        {path: '/consoles', label: 'My Consoles', Icon: Gamepad2},
    ]},
    {label: 'Social', pages: [
        {path: '/friends', label: 'Friends', Icon: Users},
        {path: '/achievements', label: 'Achievements', Icon: Trophy},
    ]},
    {label: 'Your content', pages: [
        {path: '/captures', label: 'Captures', Icon: Images},
        {path: '/activity', label: 'Activity', Icon: Activity},
    ]},
]
const androidPages = [
    {path: '/home', label: 'Cloud', Icon: Cloud},
    {path: '/consoles', label: 'Consoles', Icon: Gamepad2},
    {path: '/friends', label: 'Friends', Icon: Users},
    {path: '/profile', label: 'Profile', Icon: UserRound},
    {path: '/settings', label: 'Settings', Icon: Settings2},
]
const android = process.env.NEXT_PUBLIC_BUILD_TARGET === 'android'
export const profileDetailPages = ['/achievements', '/captures', '/activity']

export default function Sidebar({guideOpen, onGuide}: {guideOpen: boolean; onGuide: MouseEventHandler<HTMLButtonElement>}) {
    const router = useRouter()
    const {pathname} = router
    const {authState, desktop, activeAccount, accountSaved, isAuthenticated} = useAuth()
    const profile = authState?.webToken?.data.DisplayClaims?.xui?.[0]
    const name = profile && typeof profile === 'object' && 'gtg' in profile ? profile.gtg : undefined
    const accountName = activeAccount?.name || (typeof name === 'string' && name.trim() ? name.trim() : 'Xbox account')
    const friends = useXboxFriends()
    const [friendSearch, setFriendSearch] = useState('')
    const visibleFriends = useMemo(() => (friends.data ?? [])
        .filter(friend => friend.online && friend.name.toLocaleLowerCase().includes(friendSearch.trim().toLocaleLowerCase()))
        .slice(0, 6), [friends.data, friendSearch])
    const onlineCount = friends.data?.filter(friend => friend.online).length ?? 0

    if (android) return <nav className="v3-android-navigation" aria-label="StreamCloud">
        {androidPages.map(({path, label, Icon}) => <Link key={path} href={path + '/'}
            aria-current={pathname === path ? 'page' : path === '/profile' && profileDetailPages.includes(pathname) ? 'location' : undefined}>
            <span className="v3-android-navigation-icon"><Icon size={21} aria-hidden="true"/></span>
            <span>{label}</span>
        </Link>)}
        <button type="button" aria-label="Open Guide" aria-haspopup="dialog" aria-controls="v3-dashboard-guide" aria-expanded={guideOpen} onClick={onGuide}>
            <span className="v3-android-navigation-icon"><PanelTop size={21} aria-hidden="true"/></span>
            <span>Guide</span>
        </button>
    </nav>

    return <aside className="v3-sidebar">
        <nav aria-label="Primary navigation">
            {groups.map(group => <section className="v3-sidebar-group" key={group.label}>
                <h2>{group.label}</h2>
                {group.pages.map(({path, label, Icon}) => <Link key={path} href={path + '/'} aria-current={pathname === path ? 'page' : undefined}>
                    <Icon size={19} aria-hidden="true"/><span>{label}</span>
                </Link>)}
            </section>)}
            <Link className="v3-sidebar-settings" href="/settings/" aria-current={pathname === '/settings' ? 'page' : undefined}>
                <Settings2 size={19} aria-hidden="true"/><span>Settings</span>
            </Link>
        </nav>
        <section className="v3-sidebar-friends" aria-label="Online Xbox friends">
            <header><Link href="/friends/">Friends</Link><span>{onlineCount} online</span></header>
            {isAuthenticated && <label className="v3-friends-rail-search">
                <Users size={15} aria-hidden="true"/>
                <input type="search" maxLength={60} value={friendSearch} onChange={event => setFriendSearch(event.target.value)} placeholder="Find friends" aria-label="Filter online friends"/>
            </label>}
            {!isAuthenticated && <p className="v3-friends-rail-message">Sign in to see friends.</p>}
            {isAuthenticated && friends.isPending && <p className="v3-friends-rail-message" role="status">Loading friends…</p>}
            {isAuthenticated && friends.isError && <p className="v3-friends-rail-message" role="status">Friends are unavailable.</p>}
            {isAuthenticated && friends.isSuccess && visibleFriends.length === 0 && <p className="v3-friends-rail-message">{friendSearch ? 'No matching friends online.' : 'No friends online right now.'}</p>}
            {visibleFriends.length > 0 && <ul className="v3-friends-rail-list">
                {visibleFriends.map(friend => <li key={friend.id}>
                    <FriendActivityButton friend={friend} className="v3-friends-rail-card">
                        <AccountAvatar account={{id: friend.id, name: friend.name, avatar: friend.image}} name={friend.name} lazy/>
                        <span className="v3-friend-card-copy"><strong title={friend.name}>{friend.name}</strong><small>{friend.status || 'Online'}</small></span>
                        <span className="v3-friends-rail-presence" aria-hidden="true"/>
                    </FriendActivityButton>
                </li>)}
            </ul>}
            {friends.data && friends.data.filter(friend => friend.online).length > visibleFriends.length && <Link className="v3-friends-rail-more" href="/friends/">See all friends</Link>}
        </section>
        <div className="v3-sidebar-account">
            <Link className="v3-sidebar-profile" href="/profile/" aria-label="Xbox profile" aria-current={pathname === '/profile' ? 'page' : undefined}>
                <AccountAvatar account={activeAccount} name={accountName}/>
                <div className="v3-account-label"><p title={accountName}>{accountName}</p><small>{desktop && !accountSaved ? 'Session only' : 'View profile'}</small></div>
            </Link>
            <AccountAction compact/>
        </div>
    </aside>
}
