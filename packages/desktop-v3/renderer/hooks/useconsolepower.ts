import {useAuth} from '../contexts/AuthContext'
import {normalizeConsoles} from '../utils/consoles'
import {useTRPCClient} from '../utils/trpc'

export default function useConsolePower() {
    const {desktop, getWebToken} = useAuth()
    const client = useTRPCClient()
    const {uhs, token} = getWebToken()
    const wakeConsole = desktop ? window.streamcloudDesktop?.consoles?.wake : uhs && token
        ? (id:string, signal?:AbortSignal) => client.smartglass_wake_console.mutate({token:{uhs,token}, id}, {signal})
        : undefined
    const lookupConsole = async (id:string, signal:AbortSignal) => normalizeConsoles(
        await client.smartglass_consoles_list.query({uhs,token}, {signal}),
    ).find(item => item.id === id)
    return {wakeConsole, lookupConsole}
}
