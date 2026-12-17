import {useCallback, useEffect, useRef, useState, type FormEvent, type MouseEventHandler, type ReactNode} from 'react'
import Link from 'next/link'
import {useRouter} from 'next/router'
import {PanelTop, Search} from 'lucide-react'
import DashboardInput from '../../../desktop/renderer/components/ui/dashboardinput'
import useAndroidBack from '../hooks/useandroidback'
import {useAuth} from '../contexts/AuthContext'
import {AccountAvatar} from './accountpicker'
import Brand from './brand'
import DashboardGuide from './dashboardguide'
import {FriendActivityScope} from './friendactivity'
import Sidebar, {profileDetailPages} from './sidebar'

function DashboardTopbar({guideOpen, onGuide}: {guideOpen: boolean; onGuide: MouseEventHandler<HTMLButtonElement>}) {
    const router = useRouter()
    const {activeAccount, authState} = useAuth()
    const [search, setSearch] = useState('')
    const profile = authState?.webToken?.data.DisplayClaims?.xui?.[0]
    const gamertag = profile && typeof profile === 'object' && 'gtg' in profile ? profile.gtg : undefined
    const accountName = activeAccount?.name || (typeof gamertag === 'string' && gamertag.trim() ? gamertag.trim() : 'Xbox account')
    const querySearch = typeof router.query.search === 'string' ? router.query.search : ''
    useEffect(() => setSearch(querySearch), [querySearch])
    const submitSearch = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        const query = search.trim()
        void router.push({pathname: '/home/', query: query ? {search: query} : {}})
    }

    return <header className="v3-dashboard-topbar">
        <Link className="v3-dashboard-brand" href="/home/" aria-label="StreamCloud home"><Brand showVersion={false}/></Link>
        <form className="v3-dashboard-search" role="search" onSubmit={submitSearch}>
            <Search size={18} aria-hidden="true"/>
            <input type="search" maxLength={100} value={search} onChange={event => setSearch(event.target.value)} aria-label="Search games" placeholder="Search games"/>
            <button type="submit">Search</button>
        </form>
        <div className="v3-dashboard-actions">
            <button type="button" className="v3-button v3-button-secondary v3-dashboard-guide-trigger" title="Guide (controller Menu)"
                aria-label="Open Guide" aria-haspopup="dialog" aria-controls="v3-dashboard-guide" aria-expanded={guideOpen} onClick={onGuide}>
                <PanelTop size={18} aria-hidden="true"/><span>Guide</span>
            </button>
            <Link className="v3-dashboard-profile" href="/profile/" aria-label={'Xbox profile for ' + accountName}>
                <AccountAvatar account={activeAccount} name={accountName}/>
                <span>{accountName}</span>
            </Link>
        </div>
    </header>
}

export default function DashboardLayout({children, onAndroidBack}: {children: ReactNode; onAndroidBack?: () => boolean}) {
    const scope = useRef<HTMLDivElement>(null)
    const guide = useRef<HTMLDialogElement>(null)
    const [guideOpen, setGuideOpen] = useState(false)
    const router = useRouter()
    const android = process.env.NEXT_PUBLIC_BUILD_TARGET === 'android'
    const closeGuide = useCallback(() => setGuideOpen(false), [])
    const openGuide: MouseEventHandler<HTMLButtonElement> = event => {
        event.currentTarget.focus({preventScroll: true})
        setGuideOpen(true)
    }
    const toggleGuide = useCallback(() => {
        if (guide.current?.open) closeGuide()
        else if (!scope.current?.querySelector('dialog:modal')) setGuideOpen(true)
    }, [closeGuide])
    const handleBack = useCallback(() => {
        if (android && onAndroidBack?.()) return true
        if (router.pathname === '/home') return false
        if (android) void router.replace(profileDetailPages.includes(router.pathname) ? '/profile/' : '/home/')
        else void router.push('/home/')
        return true
    }, [android, onAndroidBack, router])
    useAndroidBack(handleBack)

    return <div className={android ? 'v3-dashboard v3-dashboard-android' : 'v3-dashboard'} ref={scope}>
        <FriendActivityScope>
            <DashboardInput enabled scope={scope} keyboardNavigation={false} onBack={handleBack} onMenu={toggleGuide}/>
            <Sidebar guideOpen={guideOpen} onGuide={openGuide}/>
            {android ? <main id="dashboard-content" className="v3-dashboard-content">
                <div className="v3-dashboard-inner">{children}</div>
            </main> : <div className="v3-dashboard-workspace">
                <DashboardTopbar guideOpen={guideOpen} onGuide={openGuide}/>
                <main id="dashboard-content" className="v3-dashboard-content">
                    <div className="v3-dashboard-inner">{children}</div>
                </main>
            </div>}
            <DashboardGuide dialog={guide} open={guideOpen} onClose={closeGuide}/>
        </FriendActivityScope>
    </div>
}
