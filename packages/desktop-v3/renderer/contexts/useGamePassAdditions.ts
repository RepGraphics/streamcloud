import {useQuery} from '@tanstack/react-query'
import {recentlyAddedIds} from '../utils/librarycollections'
import {useTRPCClient} from '../utils/trpc'

export default function useGamePassAdditions(market:string,language:string,enabled:boolean) {
    const client=useTRPCClient()
    return useQuery({
        queryKey:['game-pass-additions',market,language],
        queryFn:async ({signal})=>recentlyAddedIds(await client.gamepass_get_new_titles.query({market,language},{signal})),
        enabled,staleTime:30*60_000,retry:false,
    })
}
