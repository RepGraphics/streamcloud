import {useQuery} from '@tanstack/react-query'
import {useAuth} from './AuthContext'
import {useTRPCClient} from '../utils/trpc'

export default function useXboxPlaytime(xuid:string|undefined, titles:string[]) {
    const client=useTRPCClient()
    const {getWebToken}=useAuth()
    const token=getWebToken()
    const titleIds=[...new Set(titles.filter(id=>/^[1-9]\d{0,9}$/.test(id)))].slice(0,12).sort()
    return useQuery({
        queryKey:['xbox-playtime',token.uhs,xuid,titleIds],
        enabled:Boolean(xuid && token.uhs && token.token && titleIds.length),
        queryFn:({signal})=>client.xbox_playtime.query({token,xuid:xuid!,titleIds},{signal}),
        retry:false,staleTime:5*60_000,
    })
}
