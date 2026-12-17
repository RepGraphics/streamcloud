import {useAuth} from '../contexts/AuthContext'
import {useStreamPreferences} from '../contexts/StreamPreferencesContext'

export const lastConsoleSetup = {pathname: '/consoles/', query: {resume: 'last-console'}}

export default function useLastConsoleShortcut() {
    const {getWebToken, isAuthenticated} = useAuth()
    const {preferences, ready} = useStreamPreferences()
    const {uhs} = getWebToken()
    if (!isAuthenticated || !uhs || !ready) return undefined
    const console = preferences.lastPlayedConsoles.find(entry => entry.account === uhs)
    if (!console) return undefined
    return {appearance: preferences.consoleAppearances.find(entry => entry.account === uhs && entry.id === console.id)}
}
