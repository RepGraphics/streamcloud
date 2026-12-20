import { z } from 'zod'
import Http from '../lib/http.js'
import type { WebToken } from '../types/webtoken.js'

const score = z.union([z.number().int().nonnegative(), z.string().regex(/^\d{1,10}$/).transform(Number)])
    .nullish().transform(value => value ?? undefined)
const titleId = z.union([z.string(), z.number().int()]).transform(String).pipe(z.string().regex(/^\d{1,10}$/))
const game = z.object({
    titleId,
    name: z.string().trim().min(1).max(256),
    earnedAchievements: score,
    currentGamerscore: score,
    maxGamerscore: score,
    displayImage: z.string().max(2048).nullish(),
    lastUnlock: z.unknown().optional().transform(value => {
        const timestamp = typeof value === 'string' ? Date.parse(value) : NaN
        return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : undefined
    }),
})

const titleArt = z.object({titleId, displayImage: z.unknown().optional(), images: z.unknown().optional()})
const playedGame = z.object({
    type: z.literal('Game'),
    name: z.string().trim().min(1).max(256),
    titleHistory: z.object({
        visible: z.literal(true),
        lastTimePlayed: z.iso.datetime({offset: true}).transform(Date.parse).pipe(z.number().positive()),
    }),
})
const artImage = z.object({type: z.string(), url: z.string().min(1).max(2048)})
const progress = z.object({
    currentAchievements: z.number().int().nonnegative(),
    totalAchievements: z.number().int().positive(),
    currentGamerscore: z.number().int().nonnegative(),
    totalGamerscore: z.number().int().nonnegative(),
}).refine(item=>item.currentAchievements<=item.totalAchievements && item.currentGamerscore<=item.totalGamerscore)
const artTypes = ['Tile', 'FeaturePromotionalSquareArt', 'BoxArt', 'Poster']
const landscapeTypes = ['TitledHeroArt', 'Hero', 'SuperHeroArt', 'WideBackgroundImage']

function objectiveProgress(input:unknown) {
    // Multiple requirements can have different units. Do not combine their counters.
    if (!Array.isArray(input) || input.length!==1) return
    const counter=(value:unknown)=>typeof value==='string' && /^\d{1,15}$/.test(value) ? Number(value) : value
    const current=counter(input[0]?.current)
    const target=counter(input[0]?.target)
    if (typeof current==='number' && typeof target==='number' && Number.isSafeInteger(current)
        && Number.isSafeInteger(target) && current>=0 && target>0 && current<=target) return {current,target}
}

const achievement = z.object({
    id: z.string().min(1).max(128),
    serviceConfigId: z.string().max(128).nullish(),
    name: z.string().trim().max(256).nullish(),
    progressState: z.string().max(64).nullish(),
    isSecret: z.boolean().nullish(),
    progression: z.object({timeUnlocked: z.string().max(64).nullish(),requirements:z.unknown().optional()}).nullish(),
    description: z.string().max(2000).nullish(),
    lockedDescription: z.string().max(2000).nullish(),
    rewards: z.array(z.object({type: z.string(), value: z.string()})).nullish(),
    titleAssociations: z.array(z.object({name: z.string().max(256).nullish()})).nullish(),
}).transform(item => {
    const unlocked = item.progressState === 'Achieved'
    const hidden = Boolean(item.isSecret) && !unlocked
    const progress=!hidden && !unlocked && objectiveProgress(item.progression?.requirements)
    const reward = item.rewards?.find(entry => entry.type === 'Gamerscore')?.value
    const unlockedAt = unlocked && item.progression?.timeUnlocked ? Date.parse(item.progression.timeUnlocked) : NaN
    return {
        id: (item.serviceConfigId || '') + ':' + item.id,
        name: hidden ? 'Secret achievement' : item.name || 'Unnamed achievement',
        description: hidden ? 'Unlock this achievement to reveal its details.' : (unlocked ? item.description : item.lockedDescription) || undefined,
        gamerscore: !hidden && reward && /^\d{1,6}$/.test(reward) ? Number(reward) : undefined,
        game: item.titleAssociations?.[0]?.name || undefined,
        unlocked,
        ...(progress ? {progress} : {}),
        unlockedAt: Number.isFinite(unlockedAt) && unlockedAt > 0 ? unlockedAt : undefined,
    }
})

const pageSize = 50
const readPage = <Item>(schema: z.ZodType<Item>, items: unknown, paging: unknown) => {
    if (!Array.isArray(items)) throw Error('Invalid Xbox achievements response')
    const matches = items.slice(0, pageSize).flatMap(item => {
        const parsed = schema.safeParse(item)
        return parsed.success ? [parsed.data] : []
    })
    const {data: next} = z.object({continuationToken: z.string().min(1).max(4096)}).safeParse(paging)
    return {items: matches, next: next?.continuationToken}
}

type Account = { token: WebToken; xuid: string; continuationToken?: string }

function xboxHeaders(token: WebToken) {
    if (!token.uhs || !token.token) throw Error('Xbox sign-in is required')
    return {
        Authorization: 'XBL3.0 x=' + token.uhs + ';' + token.token,
        Accept: 'application/json', 'Accept-Language': 'en-US', 'x-xbl-contract-version': '2',
    }
}

export default class AchievementsController {
    private readonly http: Http

    constructor(request: typeof fetch) {
        this.http = new Http(request)
    }

    private async get(account: Account, titleId: string | undefined, signal?: AbortSignal, orderBy?: 'UnlockTime') {
        const headers = xboxHeaders(account.token)
        const params = new URLSearchParams({maxItems: String(pageSize)})
        if (titleId) params.set('titleid', titleId)
        if (account.continuationToken) params.set('continuationToken', account.continuationToken)
        if (orderBy) params.set('orderBy', orderBy)
        const base = '/users/xuid(' + account.xuid + ')'
        const path = base + (titleId ? '/achievements' : '/history/titles') + '?' + params
        try {
            const response = await this.http.getRequest('achievements.xboxlive.com', path, headers, 'GET', signal)
            return response.data as {titles?: unknown; achievements?: unknown; pagingInfo?: unknown} | null
        } catch {
            signal?.throwIfAborted()
            throw Error('Xbox achievements are unavailable')
        }
    }

    async games(account: Account, signal?: AbortSignal) {
        const response = await this.get(account, undefined, signal)
        return readPage(game, response?.titles, response?.pagingInfo)
    }

    async artwork(account: Account, signal?: AbortSignal) {
        const headers = xboxHeaders(account.token)
        const path = '/users/xuid(' + account.xuid + ')/titles/titlehistory/decoration/image,achievement'
        try {
            const {data} = await this.http.getRequest('titlehub.xboxlive.com', path, headers, 'GET', signal)
            const rows: unknown = data?.titles
            if (!Array.isArray(rows)) throw Error('Invalid Xbox title history')
            return rows.slice(0, 2000).flatMap((value: unknown) => {
                const {data: title} = titleArt.safeParse(value)
                if (!title) return []
                const urls = typeof title.displayImage === 'string' && title.displayImage.length <= 2048 ? [title.displayImage] : []
                const images = new Map<string, string>()
                if (Array.isArray(title.images)) {
                    for (const item of title.images.slice(0, 60)) {
                        const {data: image} = artImage.safeParse(item)
                        if (image && !images.has(image.type)) images.set(image.type, image.url)
                    }
                }
                for (const type of artTypes) {
                    const url = images.get(type)
                    if (url && !urls.includes(url)) urls.push(url)
                }
                const landscape = landscapeTypes.map(type => images.get(type)).find(url => url !== undefined)
                // Play history is independent of unlocks and can exist without any artwork.
                const {data: game} = playedGame.safeParse(value)
                const summary=game && progress.safeParse((value as {achievement?:unknown}).achievement).data
                return urls.length || landscape || game ? [{
                    titleId: title.titleId, urls,
                    ...(landscape && {landscape}),
                    ...(game && {played: {name: game.name, at: game.titleHistory.lastTimePlayed}}),
                    ...(summary && {progress:summary}),
                }] : []
            })
        } catch {
            signal?.throwIfAborted()
            throw Error('Xbox title artwork is unavailable')
        }
    }

    async playtime(account:Account & {titleIds:string[]},signal?:AbortSignal) {
        const requested=new Set(account.titleIds)
        const {data}=await this.http.postRequest('userstats.xboxlive.com','/batch',xboxHeaders(account.token),{
            arrangebyfield:'xuid',xuids:[account.xuid],
            stats:[...requested].map(titleid=>({name:'MinutesPlayed',titleid})),
        },'POST',signal)
        if (!Array.isArray(data?.statlistscollection)) throw Error('Xbox playtime unavailable')
        const minutes:Record<string,number>={}
        for (const list of data.statlistscollection) {
            if (list?.arrangebyfieldid!==account.xuid || !Array.isArray(list.stats)) continue
            for (const stat of list.stats) {
                if (stat?.xuid!==account.xuid || stat.name!=='MinutesPlayed' || !requested.has(stat.titleid)) continue
                const value=typeof stat.value==='string' && /^\d{1,9}(?:\.\d+)?$/.test(stat.value) ? Number(stat.value) : stat.value
                if (Number.isFinite(value) && value>=0 && value<1e9) minutes[stat.titleid]=Math.floor(value)
            }
        }
        return minutes
    }

    async details(account: Account & {titleId: string; orderBy?: 'UnlockTime'}, signal?: AbortSignal) {
        const response = await this.get(account, account.titleId, signal, account.orderBy)
        return readPage(achievement, response?.achievements, response?.pagingInfo)
    }
}
