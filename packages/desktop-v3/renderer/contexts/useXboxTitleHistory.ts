import {useQuery} from '@tanstack/react-query'
import {useAuth} from './AuthContext'
import {useTRPCClient, type RouterOutputs} from '../utils/trpc'

export type XboxTitle = RouterOutputs['achievements_get_artwork'][number]

export default function useXboxTitleHistory(xuid?: string) {
    const client = useTRPCClient()
    const {getWebToken} = useAuth()
    const token = getWebToken()
    return useQuery({
        queryKey: ['xbox-achievement-artwork', token.uhs, xuid],
        queryFn: ({signal}) => {
            if (!xuid) throw Error('Xbox profile unavailable')
            return client.achievements_get_artwork.query({xuid, token}, {signal})
        },
        enabled: Boolean(xuid && token.uhs && token.token),
        staleTime: 5 * 60 * 1000,
        retry: false,
    })
}
