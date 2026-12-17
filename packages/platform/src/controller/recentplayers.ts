import {z} from 'zod'
import Http from '../lib/http.js'
import type {WebToken} from '../types/webtoken.js'

const player = z.object({
    xuid: z.string().regex(/^\d{1,20}$/),
    gamertag: z.string().trim().min(1).max(80),
    displayPicRaw: z.string().max(2048).optional().catch(undefined),
    gamerScore: z.union([z.string().regex(/^\d{1,10}$/).transform(Number), z.number().int().nonnegative().max(9999999999)]).optional().catch(undefined),
    presenceState: z.enum(['Online', 'Away', 'Offline']).optional().catch(undefined),
    presenceText: z.string().trim().max(256).optional().catch(undefined),
})

export async function recentPlayers(request: typeof fetch, token: WebToken, signal?: AbortSignal) {
    try {
        const {data} = await new Http(request).getRequest('peoplehub.xboxlive.com', '/users/me/people/recentplayers?maxItems=50', {
            Authorization: 'XBL3.0 x=' + token.uhs + ';' + token.token,
            Accept: 'application/json', 'Accept-Language': 'en-US', 'x-xbl-contract-version': '2',
        }, 'GET', signal)
        const people: unknown = data?.people
        if (!Array.isArray(people)) throw Error('Invalid Xbox recent players')
        const seen = new Set<string>()
        return people.slice(0, 50).flatMap(value => {
            if (value?.detail?.blocked === true || value?.isQuarantined === true) return []
            const {data: person} = player.safeParse(value)
            if (!person || seen.has(person.xuid)) return []
            seen.add(person.xuid)
            return [person]
        })
    } catch {
        signal?.throwIfAborted()
        throw Error('Xbox recent players are unavailable')
    }
}
