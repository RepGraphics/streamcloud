import {useQuery} from '@tanstack/react-query'
import {xboxPerson, type XboxFriend} from '../utils/xboxpeople'
import {useAuth} from './AuthContext'
import {useTRPCClient} from '../utils/trpc'

export type {XboxFriend} from '../utils/xboxpeople'

export default function useXboxFriends() {
    const {getWebToken} = useAuth()
    const {uhs, token} = getWebToken()
    const client = useTRPCClient()
    return useQuery({
        queryKey: ['xbox-friends', uhs],
        queryFn: async ({signal}): Promise<XboxFriend[]> => {
            const response = await client.profile_get_friends.query({uhs, token}, {signal})
            if (!Array.isArray(response.data?.people)) throw Error('Friends list unavailable')
            return response.data.people.flatMap(xboxPerson)
        },
        enabled: Boolean(uhs && token),
        staleTime: 60000,
        retry: false,
    })
}
