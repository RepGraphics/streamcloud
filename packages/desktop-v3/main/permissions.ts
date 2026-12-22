// Permission queries and actual requests are separate Electron callbacks.
// The renderer opts into microphone use only when the player enables voice.
type FrameDetails = {
    isMainFrame: boolean
    requestingUrl?: string
    mediaType?: string
    mediaTypes?: string[]
}

export function allowRendererPermission(permission: string, details: FrameDetails, isAppUrl: (url: string) => boolean) {
    if (!details.isMainFrame || !details.requestingUrl || !isAppUrl(details.requestingUrl)) return false
    switch (permission) {
        case 'fullscreen':
        case 'pointerLock':
        case 'clipboard-sanitized-write':
            return true
        case 'media':
            return details.mediaTypes
                ? details.mediaTypes.length === 1 && details.mediaTypes[0] === 'audio'
                : details.mediaType === 'audio'
        default:
            return false
    }
}
