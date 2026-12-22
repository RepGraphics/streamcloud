import {xboxArtworkSources} from './xboxart'

// The exported Next.js pages use external scripts and inline layout styles.
// Xbox requests go through IPC or same-origin RPC. Media and captures use blobs.
export const rendererPolicy = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: " + xboxArtworkSources,
    "font-src 'self'",
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "connect-src 'self' blob:",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
].join('; ')

export const webRendererHeaders = {
    'Content-Security-Policy': rendererPolicy,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), geolocation=(), microphone=(self)',
}
