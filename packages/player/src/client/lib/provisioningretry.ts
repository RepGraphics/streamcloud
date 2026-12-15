export const maxProvisioningStatusRetries = 10

export function retryableProvisioningError(cause: unknown) {
    const error = cause as {
        code?: unknown
        data?: {code?: unknown; httpStatus?: unknown}
        shape?: {data?: {code?: unknown; httpStatus?: unknown}}
        cause?: {error?: {status?: unknown}}
        name?: unknown
    } | null
    const status = error?.data?.httpStatus ?? error?.shape?.data?.httpStatus ?? error?.cause?.error?.status
    if (typeof status === 'number') return status === 408 || status === 429 || status >= 500 && status <= 599
    const code = error?.code ?? error?.data?.code ?? error?.shape?.data?.code
    if (code === 'INTERNAL_SERVER_ERROR' || code === 'TOO_MANY_REQUESTS' || code === -32603) return true
    return error?.name === 'TimeoutError' || error?.name === 'AbortError' || error?.name === 'TypeError'
}

export function provisioningRetryDelay(failures: number) {
    return Math.min(1500 * 2 ** Math.min(Math.max(0, failures - 1), 2), 5000)
}
