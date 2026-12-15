import {useEffect, useState, type ReactNode} from 'react'
import {useAuth} from '../contexts/AuthContext'
import AuthHome from '../pages/auth/home'
import AuthLoading from '../pages/auth/loading'
import AccountPicker from './accountpicker'

export default function SignInGate({children}: {children: ReactNode}) {
    const {isAuthenticated, isAuthenticating, desktop, savedAccounts, persistenceError, retrySavedAndroidSignIn, savedAndroidSignIn} = useAuth()
    const [adding, setAdding] = useState(false)
    useEffect(() => {if (isAuthenticated) setAdding(false)}, [isAuthenticated])
    const notice=persistenceError&&<p className="v3-notice" role="alert">{persistenceError}</p>
    if (isAuthenticated) return <>{notice}{children}</>
    if (isAuthenticating) return <AuthLoading/>
    const hasAccounts = desktop && savedAccounts.length > 0
    if (hasAccounts && !adding) return <>{notice}<AccountPicker onAdd={() => setAdding(true)}/></>
    return <>{notice}<AuthHome onBack={hasAccounts ? () => setAdding(false) : undefined}
        onRetrySavedSignIn={savedAndroidSignIn ? retrySavedAndroidSignIn : undefined}/></>
}
