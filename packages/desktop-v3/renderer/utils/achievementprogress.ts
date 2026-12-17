type AchievementGame = {
    currentGamerscore?: number
    maxGamerscore?: number
    earnedAchievements?: number
}

type Page<Item> = {items: Item[]; next?: string}

export function nextAchievementPage(page: Page<unknown>, _pages: Page<unknown>[], _param: string | undefined, previous: (string | undefined)[]) {
    return previous.includes(page.next) ? undefined : page.next
}

export function loadedAchievementItems<Item>(pages: Page<Item>[] | undefined, id: (item: Item) => string) {
    const items = new Map<string, Item>()
    for (const page of pages ?? []) {
        for (const item of page.items) items.set(id(item), item)
    }
    return Array.from(items.values())
}

export function gamerscoreCompletion({currentGamerscore, maxGamerscore}: AchievementGame) {
    return maxGamerscore && currentGamerscore !== undefined ? Math.min(1, currentGamerscore / maxGamerscore) : -1
}

export function achievementGameProgress(game: AchievementGame) {
    if (gamerscoreCompletion(game) === 1) return 'complete'
    if ((game.earnedAchievements ?? 0) > 0 || (game.currentGamerscore ?? 0) > 0) return 'started'
    if (game.earnedAchievements === 0) return 'not-started'
    return 'unknown'
}
