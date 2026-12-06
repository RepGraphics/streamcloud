// Keep one request in flight. A stalled transport must not disable liveness
// monitoring forever or start overlapping keepalive requests.
export const heartbeatTimeoutMs=45000
export const heartbeatIntervalMs=20000
export const heartbeatRetryMs=5000
export interface KeepaliveDiagnostics {
    sent: number
    acknowledged: number
    rejected: number
    timedOut: number
    lastAckAgeMs?: number
}

export class StreamHeartbeat{
    private timer:ReturnType<typeof setTimeout>|undefined
    private deadline:ReturnType<typeof setTimeout>|undefined
    private started=false
    private disposed=false
    private failures=0
    private counts={sent:0,acknowledged:0,rejected:0,timedOut:0}
    private lastAckAt?: number
    constructor(
        private send:()=>Promise<unknown>,
        private fail:()=>void,
        private hasRecentVideoProgress:()=>boolean,
        private schedule=setTimeout.bind(globalThis),
        private cancel=clearTimeout.bind(globalThis),
    ){}
    start(){
        if(this.started||this.disposed)return
        this.started=true
        void this.run()
    }
    diagnostics(): KeepaliveDiagnostics | undefined {
        if (!this.counts.sent) return
        const age = this.lastAckAt === undefined ? undefined : Math.max(0,Math.round(performance.now()-this.lastAckAt))
        return {...this.counts,...(age===undefined?{}:{lastAckAgeMs:age})}
    }
    private terminate(){
        if(this.disposed)return
        this.dispose()
        this.fail()
    }
    private async run(){
        if(this.disposed)return
        this.timer=undefined
        this.counts.sent++
        this.deadline=this.schedule(()=>{
            if(this.disposed)return
            this.counts.timedOut++
            this.terminate()
        },heartbeatTimeoutMs)
        try{
            await this.send()
            if(this.disposed)return
            this.counts.acknowledged++
            this.lastAckAt=performance.now()
            this.failures=0
        }catch{
            if(this.disposed)return
            this.counts.rejected++
            this.failures++
            // The media connection can keep working when the separate Xbox
            // keepalive service rejects requests. Resume normal polling while it does.
            if(this.failures>=3&&!this.hasRecentVideoProgress()){this.terminate();return}
        }finally{
            if(this.deadline!==undefined)this.cancel(this.deadline)
            this.deadline=undefined
        }
        const delay=this.failures>0&&this.failures<3?heartbeatRetryMs:heartbeatIntervalMs
        if(!this.disposed)this.timer=this.schedule(()=>{void this.run()},delay)
    }
    dispose(){
        this.disposed=true
        if(this.timer!==undefined)this.cancel(this.timer)
        if(this.deadline!==undefined)this.cancel(this.deadline)
        this.timer=undefined;this.deadline=undefined
    }
}
