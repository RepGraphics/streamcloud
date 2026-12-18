import {useEffect, useRef, type RefObject} from 'react'
import Link from 'next/link'
import {useRouter} from 'next/router'
import {ArrowRight, House, Library, Settings2, Trophy, Users, X} from 'lucide-react'
import {useAuth} from '../contexts/AuthContext'
import useLastConsoleShortcut, {lastConsoleSetup} from '../hooks/uselastconsoleshortcut'
import {AccountAvatar} from './accountpicker'
import {ConsoleArt} from './consoleappearance'

const destinations = [
    {path: '/home', label: 'Home', Icon: House},
    {path: '/my-games', label: 'My Games', Icon: Library},
    {path: '/friends', label: 'Friends', Icon: Users},
    {path: '/achievements', label: 'Achievements', Icon: Trophy},
    {path: '/settings', label: 'Settings', Icon: Settings2},
]

export default function DashboardGuide({dialog, open, onClose}: {
    dialog: RefObject<HTMLDialogElement | null>
    open: boolean
    onClose: () => void
}) {
    const {pathname} = useRouter()
    const {activeAccount, authState} = useAuth()
    const claim = authState?.webToken?.data.DisplayClaims?.xui?.[0]
    const gamertag = claim && typeof claim === 'object' && 'gtg' in claim ? claim.gtg : undefined
    const name = activeAccount?.name || (typeof gamertag === 'string' && gamertag.trim()) || 'Xbox account'
    const recent = useLastConsoleShortcut()
    const appearance = recent?.appearance
    const consoleShortcut = useRef<HTMLAnchorElement>(null)

    useEffect(() => {
        const element = dialog.current
        if (!open || !element) return
        element.showModal()
        consoleShortcut.current?.focus()
        return () => {if (element.open) element.close()}
    }, [dialog, open])

    return <dialog id="v3-dashboard-guide" className="v3-dashboard-guide" ref={dialog} aria-labelledby="v3-guide-title"
        onCancel={event => {event.preventDefault(); onClose()}}>
        <header className="v3-guide-header">
            <h2 id="v3-guide-title">Guide</h2>
            <button type="button" className="v3-button v3-button-secondary v3-icon-button" aria-label="Close Guide" onClick={onClose}>
                <X size={19} aria-hidden="true"/>
            </button>
        </header>
        <Link className="v3-guide-profile" href="/profile/" aria-current={pathname === '/profile' ? 'page' : undefined} onClick={onClose}>
            <AccountAvatar account={activeAccount} name={name}/>
            <span><strong>{name}</strong><small>Xbox profile</small></span>
            <ArrowRight size={17} aria-hidden="true"/>
        </Link>
        <Link className="v3-guide-console" ref={consoleShortcut} href={recent ? lastConsoleSetup : '/consoles/'} onClick={onClose}>
            <ConsoleArt icon={appearance?.icon} image={appearance?.image}/>
            <span><strong>{recent ? appearance?.name ?? 'Last played Xbox' : 'My Consoles'}</strong>
                <small>{recent ? 'Open Remote Play setup' : 'Remote Play'}</small></span>
            <ArrowRight size={18} aria-hidden="true"/>
        </Link>
        <nav className="v3-guide-links" aria-label="Guide shortcuts">
            {destinations.map(({path, label, Icon}) => <Link key={path} href={path + '/'}
                aria-current={pathname === path ? 'page' : undefined} onClick={onClose}>
                <Icon size={19} aria-hidden="true"/>{label}
            </Link>)}
        </nav>
        <p className="v3-guide-controls"><kbd>B</kbd> Close Guide</p>
    </dialog>
}
