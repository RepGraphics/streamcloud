type AuthReply = {id: number; status?: number; token?: string}
type AuthBridge = {
    postMessage(message: string): void
    onmessage: ((event: MessageEvent<string>) => void) | null
}

const origin = 'https://appassets.androidplatform.net'
const maxTokenLength = 16_384
let sequence = 0
let boundBridge: AuthBridge | undefined
const pending = new Map<number, (reply?: AuthReply) => void>()

function getBridge() {
    const webView = window as Window & {streamcloudAuth?: AuthBridge}
    if (window.location.origin !== origin || !webView.streamcloudAuth) {
        throw new Error('Secure Android credential storage is unavailable.')
    }
    const bridge = webView.streamcloudAuth
    if (boundBridge !== bridge) {
        boundBridge = bridge
        bridge.onmessage = event => {
            try {
                const reply: AuthReply = JSON.parse(event.data)
                pending.get(reply.id)?.(reply)
            } catch {
                // Invalid replies never result in successful storage operations.
            }
        }
    }
    return bridge
}

function call(operation: 'read' | 'save' | 'clear', token?: string): Promise<AuthReply> {
    const bridge = getBridge()
    const id = ++sequence
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            pending.delete(id)
            reject(new Error('Secure Android credential storage timed out.'))
        }, 20_000)
        const finish = (reply?: AuthReply) => {
            clearTimeout(timer)
            pending.delete(id)
            if (!reply || !Number.isInteger(reply.status) || (reply.status as number) < 200 || (reply.status as number) >= 300) {
                reject(new Error('Secure Android credential storage failed.'))
                return
            }
            resolve(reply)
        }
        pending.set(id, finish)
        try {
            bridge.postMessage(JSON.stringify({id, operation, ...(token === undefined ? {} : {token})}))
        } catch {
            finish()
        }
    })
}

export async function readAndroidRefreshToken(): Promise<string | null> {
    const reply = await call('read')
    if (reply.token === undefined) return null
    if (!reply.token || reply.token.length > maxTokenLength) {
        throw new Error('Saved Android credentials are invalid.')
    }
    return reply.token
}

export async function saveAndroidRefreshToken(token: string): Promise<void> {
    if (!token || token.length > maxTokenLength) throw new Error('Microsoft credentials are invalid.')
    await call('save', token)
}

export async function clearAndroidRefreshToken(): Promise<void> {
    await call('clear')
}
