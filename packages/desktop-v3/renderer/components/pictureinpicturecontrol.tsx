import {useEffect,useRef,useState} from 'react'
import {WebPictureInPicture} from '../utils/webpictureinpicture'

export default function PictureInPictureControl({surface,enabled=true}:{surface:()=>HTMLElement|null;enabled?:boolean}){
    const controller=useRef<WebPictureInPicture|null>(null)
    const [available,setAvailable]=useState(false)
    const [active,setActive]=useState(false)
    const [busy,setBusy]=useState(false)
    const [error,setError]=useState(false)
    const [nativeAndroid,setNativeAndroid]=useState(process.env.NEXT_PUBLIC_BUILD_TARGET==='android')
    const surfaceRef=useRef(surface)
    surfaceRef.current=surface
    const video=()=>surfaceRef.current()?.querySelector<HTMLVideoElement>('#playerContainer video')??null
    useEffect(()=>{
        if(window.greenlightPictureInPicture)setNativeAndroid(true)
    },[])
    useEffect(()=>{
        if(!nativeAndroid)return
        const update=(event:Event)=>setActive((event as CustomEvent<boolean>).detail===true)
        const failed=()=>setError(true)
        setAvailable(Boolean(window.greenlightPictureInPicture)&&enabled)
        window.addEventListener('greenlight:android-pip',update)
        window.addEventListener('greenlight:android-pip-error',failed)
        return()=>{
            window.removeEventListener('greenlight:android-pip',update)
            window.removeEventListener('greenlight:android-pip-error',failed)
        }
    },[nativeAndroid,enabled])
    useEffect(()=>{
        if(nativeAndroid)return
        const current=new WebPictureInPicture(document)
        controller.current=current
        const refresh=()=>{
            const state=current.state(video())
            setAvailable(state.available);setActive(state.active);setBusy(state.busy)
        }
        refresh()
        const timer=setInterval(refresh,500)
        return()=>{clearInterval(timer);controller.current=null;current.dispose()}
    },[nativeAndroid])
    const toggle=async()=>{
        if(nativeAndroid){
            const bridge=window.greenlightPictureInPicture
            if(!bridge){setError(true);return}
            setError(false);setBusy(true)
            try{bridge.postMessage('enter')}
            catch{setError(true)}
            finally{setBusy(false)}
            return
        }
        const current=controller.current
        if(!current)return
        setError(false);setBusy(true)
        try{await current.toggle(video())}
        catch{if(controller.current===current)setError(true)}
        finally{
            if(controller.current===current){
                const state=current.state(video())
                setAvailable(state.available);setActive(state.active);setBusy(state.busy)
            }
        }
    }
    return <div className="my-2">
        <button type="button" className="rounded border border-white/20 px-4 py-2 disabled:opacity-50" disabled={!available||busy||active} aria-pressed={active} onClick={()=>void toggle()}>{active?'Picture-in-picture active':'Picture-in-picture'}</button>
        {error&&<p role="alert" className="text-sm">{nativeAndroid?'Android could not enter picture-in-picture. Return to the app and try again.':'Picture-in-picture could not be changed. Check browser support or close another picture-in-picture video.'}</p>}
        {!available&&!active&&<p className="text-sm text-white/60">{nativeAndroid?'Picture-in-picture is unavailable in this Android WebView.':'Picture-in-picture requires decoded video and browser support.'}</p>}
    </div>
}
