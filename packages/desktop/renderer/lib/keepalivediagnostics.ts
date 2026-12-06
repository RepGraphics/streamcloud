import type {KeepaliveDiagnostics} from '../../../player/src/client/lib/heartbeat'
export type {KeepaliveDiagnostics}

const count = (value:unknown):value is number =>
    typeof value==='number' && Number.isSafeInteger(value) && value>=0 && value<=100000

export function readKeepaliveDiagnostics(value:unknown):KeepaliveDiagnostics|undefined {
    if (!value || typeof value!=='object' || Array.isArray(value)) return
    const {sent,acknowledged,rejected,timedOut,lastAckAgeMs}=value as Partial<KeepaliveDiagnostics>
    if (!count(sent) || !sent || !count(acknowledged) || !count(rejected) || !count(timedOut)) return
    const pending=sent-acknowledged-rejected-timedOut
    if (pending<0 || pending>1) return
    const age=acknowledged>0 && typeof lastAckAgeMs==='number' && Number.isFinite(lastAckAgeMs)
        && lastAckAgeMs>=0 && lastAckAgeMs<=86400000 ? Math.round(lastAckAgeMs) : undefined
    return {sent,acknowledged,rejected,timedOut,...(age===undefined?{}:{lastAckAgeMs:age})}
}
