import {xboxImage} from '../../shared/xboxart'

export type XboxFriend = {
    id: string
    name: string
    image?: string
    status?: string
    online: boolean
    favorite: boolean
    gamerscore?: number
    bio?: string
    followers?: number
    following?: number
    color?: string
}

function count(value: unknown) {
    const number = typeof value === 'string' && /^\d{1,10}$/.test(value) ? Number(value) : value
    return typeof number === 'number' && Number.isSafeInteger(number) && number >= 0 ? number : undefined
}

function label(value: unknown, max: number) {
    return typeof value === 'string' ? value.trim().slice(0, max) || undefined : undefined
}

export function xboxPerson(person: {
    xuid: string; gamertag: string; displayPicRaw?: string; presenceText?: string; presenceState?: string
    isFavorite?: boolean; gamerScore?: number | string; preferredColor?: {primaryColor?: string}
    detail?: {bio?: string; followerCount?: number; followingCount?: number; blocked?: boolean}
}): XboxFriend[] {
    const name = label(person?.gamertag, 80)
    if (!name || typeof person.xuid !== 'string' || !/^\d{1,20}$/.test(person.xuid) || person.detail?.blocked) return []
    const color = person.preferredColor?.primaryColor
    return [{
        id: person.xuid, name, image: xboxImage(person.displayPicRaw),
        status: label(person.presenceText, 256) || label(person.presenceState, 32),
        online: person.presenceState === 'Online', favorite: person.isFavorite === true,
        gamerscore: count(person.gamerScore), bio: label(person.detail?.bio, 500),
        followers: count(person.detail?.followerCount), following: count(person.detail?.followingCount),
        color: typeof color === 'string' && /^#?[\da-f]{6}$/i.test(color) ? '#' + color.slice(-6) : undefined,
    }]
}

type Profile = {xuid: string; name: string; avatar?: string; gamerscore?: number}

export function gamerscoreBoard(friends: XboxFriend[], account?: Profile) {
    const players = new Map<string, XboxFriend>()
    if (account) players.set(account.xuid, {
        id: account.xuid, name: account.name, image: account.avatar, gamerscore: account.gamerscore,
        online: false, favorite: false,
    })
    for (const friend of friends) if (!players.has(friend.id)) players.set(friend.id, friend)
    const sorted = Array.from(players.values()).flatMap(player => player.gamerscore === undefined ? [] :
        [{player, score: player.gamerscore, self: player.id === account?.xuid}])
        .sort((a,b) => b.score - a.score || a.player.name.localeCompare(b.player.name))
    let rank = 0
    return sorted.map((entry,index) => {
        if (entry.score !== sorted[index-1]?.score) rank = index + 1
        return {...entry, rank}
    })
}
