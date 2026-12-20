import {useInfiniteQuery} from '@tanstack/react-query'
import {nextAchievementPage} from '../utils/achievementprogress'
import {useTRPCClient} from '../utils/trpc'
import {useAuth} from './AuthContext'

export default function useGameAchievements(xuid:string|undefined,title:string,orderBy?:'UnlockTime',tracking=false) {
    const client=useTRPCClient()
    const {getWebToken}=useAuth()
    const token=getWebToken()
    return useInfiniteQuery({
        queryKey:['xbox-achievements',token.uhs,xuid,title,orderBy],
        enabled:Boolean(xuid && token.uhs && token.token && title),
        queryFn:({pageParam,signal})=>client.achievements_get_title.query({
            xuid:xuid!,token,titleId:title,continuationToken:pageParam,orderBy,
        },{signal}),
        initialPageParam:undefined as string|undefined,
        getNextPageParam:nextAchievementPage,
        staleTime:60_000,
        refetchInterval:tracking?60_000:false,
        retry:false,
    })
}
