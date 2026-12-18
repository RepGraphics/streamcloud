import {useEffect, useRef, useState} from 'react'
import {useQuery, useQueryClient} from '@tanstack/react-query'
import {Download, Play, Trash2} from 'lucide-react'
import {useAuth} from '../contexts/AuthContext'
import {useStreamPreferences} from '../contexts/StreamPreferencesContext'
import {useTRPCClient} from '../utils/trpc'
import {normalizeConsoles} from '../utils/consoles'

type Props = {name:string} & (
    {action:'install'; productId:string; device?:{id:string;name:string}} |
    {action:'launch'|'uninstall'; gameKey:string; device:{id:string; name:string}; drive?:string}
)

export default function ConsoleGameAction(props:Props) {
    const [open,setOpen] = useState(false)
    const Icon = {install:Download,uninstall:Trash2,launch:Play}[props.action]
    return <>
        <button className="v3-button v3-button-secondary" type="button" aria-haspopup="dialog"
            onClick={event=>{event.currentTarget.focus(); setOpen(true)}}>
            <Icon size={16} aria-hidden="true"/> {props.action==='install' ? 'Install on Xbox' : props.action==='launch' ? 'Launch' : 'Uninstall'}
        </button>
        {open && <ConfirmGameAction {...props} dismiss={()=>setOpen(false)}/>}
    </>
}

function ConfirmGameAction(props:Props & {dismiss:()=>void}) {
    const dialog = useRef<HTMLDialogElement>(null)
    const client = useTRPCClient()
    const cache = useQueryClient()
    const {getWebToken} = useAuth()
    const token = getWebToken()
    const {preferences} = useStreamPreferences()
    const [selected,setSelected] = useState(props.device?.id ?? '')
    const [pending,setPending] = useState(false)
    const [message,setMessage] = useState('')
    const request = useRef<AbortController|null>(null)
    const refresh = useRef<string | undefined>(undefined)
    useEffect(() => {
        const element = dialog.current
        element?.showModal()
        return () => {request.current?.abort(); if(element?.open) element.close()}
    }, [])
    const consoles = useQuery({
        queryKey:['install-consoles',token.uhs],
        queryFn:async ({signal}) => normalizeConsoles(await client.smartglass_consoles_list.query(token,{signal}))
            .filter(item=>item.remoteManagementEnabled),
        enabled:props.action==='install' && !props.device,
        retry:false,
    })
    const devices = consoles.data?.map(item=>({
        ...item, name:preferences.consoleAppearances.find(entry=>entry.account===token.uhs && entry.id===item.id)?.name ?? item.name,
    }))
    const device = props.device ?? devices?.find(item=>item.id===selected)
    const label = {install:'Install',uninstall:'Uninstall',launch:'Launch'}[props.action]
    const send = async () => {
        if (!device || request.current) return
        const controller = new AbortController()
        request.current = controller
        setPending(true)
        try {
            const game = props.action==='install' ? {action:props.action,productId:props.productId}
                : {action:props.action,gameKey:props.gameKey}
            const result = await client.smartglass_manage_game.mutate({token,id:device.id,game},{signal:controller.signal})
            const feedback = {
                denied:'Xbox denied access. Check remote features and sign back into the account linked to this console.',
                rejected:'Xbox rejected the '+label.toLowerCase()+' request. Check the console’s connection and try managing this game on the Xbox.',
                accepted:'Xbox accepted the '+label.toLowerCase()+' request on '+device.name+'. Check My games & apps for progress.',
                changed:'This copy changed or was removed. Refresh the library before trying again.',
                installed:'This game is already installed on this Xbox.',
                unavailable:'Launch is unavailable. Check that the console is on and refresh its library.',
                busy:'Another console command is in progress.',
                sent:label+' request sent to '+device.name+'. '+(props.action==='launch' ? 'Check the console for playback.' : 'Check My games & apps on Xbox for progress.'),
            }
            setMessage(feedback[result])
            if (['sent','accepted','changed','installed'].includes(result)) refresh.current=device.id
        } catch {
            setMessage('Couldn’t confirm this request. Check the console before trying again.')
        } finally {
            request.current = null
            setPending(false)
        }
    }
    return <dialog ref={dialog} className="v3-game-dialog v3-game-command" aria-label={label+' '+props.name}
            onCancel={event=>{if(request.current) event.preventDefault()}}
            onClose={()=>{
                if(dialog.current?.open) return
                // Refresh after dismissal so a disappearing card cannot close its own receipt.
                if (refresh.current) void cache.invalidateQueries({queryKey:['xbox-console-library',token.uhs,refresh.current]})
                props.dismiss()
            }}>
            <div className="v3-game-dialog-body">
                <h2>{label} {props.name}{!message && '?'}</h2>
                {message ? <p role="status">{message}</p> : props.action==='install' ? <>
                    {props.device ? <p>{props.device.name}</p> : consoles.isFetching ? <p role="status">Checking your consoles…</p>
                        : consoles.isError ? <p role="alert">Can’t load consoles. Close this window and try again.</p>
                        : devices?.length ? <label className="v3-setting">Choose a console
                            <select className="v3-field" value={selected} disabled={pending} onChange={event=>setSelected(event.target.value)}>
                                <option value="">Select Xbox</option>
                                {devices.map((item,i)=><option key={item.id} value={item.id}>{item.name}{devices.some(other=>other.id!==item.id && other.name===item.name) ? ' · '+(i+1) : ''}</option>)}
                            </select>
                        </label> : <p>Enable remote management on your Xbox to install games.</p>}
                    <p>Xbox chooses the installation drive. Availability depends on your console and licence. This won’t purchase the game.</p>
                </> : <>
                    <p>{props.device.name}{props.drive && ' · '+props.drive}</p>
                    <p>{props.action==='uninstall' ? 'This removes the installed game from this Xbox. You’ll need to install it again to play.' : 'This can interrupt the game or app currently running on this Xbox.'}</p>
                </>}
                <div className="v3-actions">
                    {pending && <p role="status">Waiting for Xbox…</p>}
                    <button className="v3-button v3-button-secondary" type="button" disabled={pending}
                        onClick={()=>dialog.current?.close()}>{message ? 'Done' : 'Cancel'}</button>
                    {!message && <button className={'v3-button '+(props.action==='uninstall'?'v3-account-remove-confirm':'v3-button-primary')}
                        type="button" disabled={pending || !device || (props.action==='install' && !props.device && (consoles.isError || consoles.isFetching))}
                        onClick={()=>void send()}>{pending ? 'Sending…' : label}</button>}
                </div>
            </div>
        </dialog>
}
