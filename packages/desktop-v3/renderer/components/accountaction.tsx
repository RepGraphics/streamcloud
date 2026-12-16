import {useEffect, useRef, useState} from 'react'
import {ArrowLeftRight, LogOut} from 'lucide-react'
import {useRouter} from 'next/router'
import {useAuth} from '../contexts/AuthContext'

export default function AccountAction({compact = false}: {compact?: boolean}) {
    const router = useRouter()
    const {desktop, logout, savedAccounts} = useAuth()
    const dialog = useRef<HTMLDialogElement>(null)
    const [confirming, setConfirming] = useState(false)
    const canSwitch = desktop && savedAccounts.length > 0
    const label = canSwitch ? 'Switch account' : 'Sign out'

    useEffect(() => {
        const element = dialog.current
        if (confirming) element?.showModal()
        return () => {if (element?.open) element.close()}
    }, [confirming])

    async function finishSignOut() {
        dialog.current?.close()
        await logout()
        if ((desktop || process.env.NEXT_PUBLIC_BUILD_TARGET === 'android') && router.pathname !== '/app') void router.replace('/app/')
    }

    function signOut() {
        if (canSwitch) finishSignOut()
        else setConfirming(true)
    }

    return <>
        <button className={'v3-button ' + (compact ? 'v3-sign-out' : 'v3-button-secondary')} aria-label={label} title={label} type="button" onClick={signOut}>
            {canSwitch ? <ArrowLeftRight size={17} aria-hidden="true"/> : <LogOut size={17} aria-hidden="true"/>}
            {!compact && label}
        </button>
        {!canSwitch && <dialog className="v3-game-dialog" ref={dialog} aria-labelledby="v3-sign-out-title"
            onCancel={event => {event.preventDefault();dialog.current?.close()}}
            onClose={() => setConfirming(false)}>
            <div className="v3-game-dialog-body">
                <h2 id="v3-sign-out-title">Sign out of StreamCloud?</h2>
                <p>Your saved Xbox sign-in will be removed from this device.</p>
                <div className="v3-actions">
                    <button className="v3-button v3-button-secondary" type="button" onClick={() => dialog.current?.close()}>Cancel</button>
                    <button className="v3-button v3-button-primary" type="button" onClick={finishSignOut}>Confirm sign out</button>
                </div>
            </div>
        </dialog>}
    </>
}
