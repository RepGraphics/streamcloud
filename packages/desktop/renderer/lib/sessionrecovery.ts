import type {DiagnosticSample} from './streamdiagnostics'
import {validSessionBitrate} from './sessionquality'

// Only retry console sessions automatically after a previously established connection.
export function recoveryDelay(enabled:boolean, cloud:boolean, connected:boolean, failures:number):number|null {
    if(!enabled || cloud || !connected || !Number.isInteger(failures) || failures<0 || failures>=2) return null
    return [3000,8000][failures]
}

export function playbackRecoveryDelay(enabled: boolean, cloud: boolean, playedVideo: boolean, reason: string): number | null {
    if (!['transport', 'media', 'stats', 'heartbeat', 'xbox-no-client-connection'].includes(reason)) return null
    return recoveryDelay(enabled, cloud, playedVideo, 0)
}

export const stablePlaybackForRetrySeconds = 120

export function hasStablePlaybackForRetry(samples: DiagnosticSample[]): boolean {
    const end = samples.at(-1)?.elapsedSeconds
    if (end === undefined) return false
    let nextTime = end
    for (let index = samples.length - 1; index >= 0; index--) {
        const sample = samples[index]
        if (sample.statsFresh !== true || sample.peerState !== 'connected' || !(sample.fps > 0) || !(sample.width > 0 && sample.height > 0)
            || !Number.isFinite(sample.elapsedSeconds) || sample.elapsedSeconds > nextTime || nextTime - sample.elapsedSeconds > 3) return false
        if (end - sample.elapsedSeconds >= stablePlaybackForRetrySeconds) return true
        nextTime = sample.elapsedSeconds
    }
    return false
}

export class ManualReconnect {
    private pending=false
    private disposed=false
    get busy(){return this.pending}
    dispose(){this.disposed=true}
    async run(stop:()=>Promise<unknown>,restart:()=>void,onError:()=>void){
        if(this.pending||this.disposed)return false
        this.pending=true
        try{await stop();if(this.disposed)return false;restart();return true}
        catch{if(!this.disposed)onError();return false}
        finally{this.pending=false}
    }
}

// A budget belongs to one console visit, not to a remounted Classic player.
export class ClassicRecoveryBudget {
    private connected=false
    private attempts=0
    private cap:number|null=null
    private history:Array<{state:string;reason:string;samples:DiagnosticSample[]}>=[]
    get bitrateOverride(){return this.cap}
    get previousAttempts(){return this.history}
    applyBitrate(cap:number){if(validSessionBitrate(cap))this.cap=cap}
    rememberAttempt(reason:string,samples:DiagnosticSample[]){this.history=[...this.history.slice(-2),{state:reason?'Error':'Connected',reason,samples:samples.slice(-300).map(sample=>({...sample}))}]}
    markConnected(){this.connected=true}
    recordRetry(automatic:boolean){
        if(automatic)this.attempts++
        else{this.attempts=0;this.connected=false}
    }
    delay(enabled:boolean,cloud:boolean,state:{error:string;active:boolean;blocked:boolean}){
        if(!state.active||state.blocked||!['closed','keepalive','provisioning','unavailable','stats'].includes(state.error))return null
        return recoveryDelay(enabled,cloud,this.connected,this.attempts)
    }
}
