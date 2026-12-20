import Head from 'next/head'
import {useRouter} from 'next/router'
import RemotePlay from '../components/remoteplay'
import {type WebStreamTarget} from '../utils/remotesession'

function queryValue(value:string|string[]|undefined){
    return typeof value==='string'?value:null
}

function streamTarget(query:Record<string,string|string[]|undefined>):WebStreamTarget|null{
    const type=queryValue(query.type)
    const id=queryValue(query.id)
    const name=queryValue(query.name)
    if(!id||id.length>160||!name||name.length>128)return null
    if(type==='home')return {id,name,type}
    const xboxTitleId=queryValue(query.xboxTitleId)
    if(type==='cloud'&&queryValue(query.entitled)==='true')return {id,name,type,entitled:true,
        xboxTitleId:xboxTitleId && /^[1-9]\d{0,9}$/.test(xboxTitleId)?xboxTitleId:undefined}
    return null
}

export default function StreamWindowPage(){
    const router=useRouter()
    if(!router.isReady)return <main className="v3-session"><p role="status">Loading stream setup…</p></main>
    const target=streamTarget(router.query)
    if(!target)return <main className="v3-session">
        <Head><title>StreamCloud — Invalid stream window</title></Head>
        <section className="v3-panel v3-start-failure">
            <h1>Stream window unavailable</h1>
            <p>Open a separate stream window from the Remote Play or Cloud Gaming setup page.</p>
        </section>
    </main>
    return <RemotePlay target={target} onExit={()=>{
        if(window.opener)window.close()
        else void router.replace('/home/')
    }}/>
}
