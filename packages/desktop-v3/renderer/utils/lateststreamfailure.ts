import type {webDiagnosticReport} from './webdiagnostics'

type Report = ReturnType<typeof webDiagnosticReport>
let latest: {account:string; time:number; report:Report}|undefined

export function rememberStreamFailure(account:string, report:Report) {
    if (account && (report.state==='Error' || report.state==='Failed') && report.failureReason) latest={account,time:Date.now(),report}
}

export function latestStreamFailure(account:string) {
    if (latest?.account!==account) return
    return {time:latest.time,report:latest.report}
}

export function clearLatestStreamFailure() {
    latest=undefined
}
