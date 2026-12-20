import {useState} from 'react'
import {Keyboard, Plus} from 'lucide-react'
import {normalizeKeyboardController,type KeyboardController} from '../../../player/src/client/lib/input/keyboardcontroller'
import {assignedProfile,assignProfile,assignmentLimit,profileNameError,profileNameLimit,
    type BindingTarget,type KeyboardProfile} from '../../shared/keyboardprofiles'
import {useStreamPreferences} from '../contexts/StreamPreferencesContext'
import KeyboardBindings,{showBinding} from './keyboardbindings'
import KeyboardInputTest from './keyboardinputtest'

type Session = {
    target:BindingTarget
    name:string
    controls:KeyboardController
    onSelect:(name:string,controls:KeyboardController)=>void
}

const button='v3-button v3-button-secondary'
const primary='v3-button v3-button-primary'

export default function KeyboardProfiles({session}:{session?:Session}) {
    const {preferences,savePreferences,storageAvailable}=useStreamPreferences()
    const profiles=preferences.keyboardProfiles
    const [editing,setEditing]=useState('')
    const [action,setAction]=useState<'create'|'rename'|'delete'|null>(null)
    const [draft,setDraft]=useState('')
    const [link,setLink]=useState(false)
    const [message,setMessage]=useState('')
    const selected=profiles.find(item=>item.name===(session?.name??editing))
    const controls=session?.controls??selected?.controls??preferences.keyboardControls
    const target=session?.target
    const linked=target && assignedProfile(profiles,target)
    const targetLabel=target?.type==='cloud'?'this game':'this Xbox'
    const canLink=linked || profiles.reduce((total,item)=>total+item.targets.length,0)<assignmentLimit
    const dirty=session && selected && JSON.stringify(normalizeKeyboardController(controls))!==JSON.stringify(selected.controls)
    const error=profileNameError(profiles,draft,action==='rename'?selected?.name:undefined)

    function save(change:(items:KeyboardProfile[])=>KeyboardProfile[]) {
        void savePreferences(previous=>({...previous,keyboardProfiles:change(previous.keyboardProfiles)}))
    }
    function select(name:string,value:KeyboardController) {
        if (session) session.onSelect(name,value)
        else setEditing(name)
        setAction(null)
        setMessage('')
    }
    function update(value:KeyboardController) {
        if (selected) save(items=>items.map(item=>item.name===selected.name?{...item,controls:value}:item))
        else void savePreferences(previous=>({...previous,keyboardControls:value}))
    }
    function submit() {
        if (error) return
        const name=draft.trim()
        if (action==='rename' && selected) {
            save(items=>items.map(item=>item.name===selected.name?{...item,name}:item))
        } else {
            save(items=>{
                const next=[...items,{name,controls,targets:[]}]
                return link && target ? assignProfile(next,target,name) : next
            })
        }
        select(name,controls)
    }

    return <section className="v3-key-profiles" aria-label="Game binding profiles">
        <div className="v3-key-profile-header">
            <Keyboard size={20} aria-hidden="true"/>
            <strong>Game binding profiles</strong>
            {!action && <button className={button} type="button" onClick={()=>{
                setDraft(target?.name.slice(0,profileNameLimit)??'')
                setLink(Boolean(target && canLink && !linked))
                setAction('create')
                setMessage('')
            }}><Plus size={16}/> New profile</button>}
        </div>
        <select className="v3-field" aria-label="Binding profile" value={selected?.name??''} disabled={!!action}
            onChange={event=>{
                const next=profiles.find(item=>item.name===event.target.value)
                select(next?.name??'',next?.controls??preferences.keyboardControls)
            }}>
            <option value="">{session && !selected ? 'Current bindings' : 'Device defaults'}</option>
            {profiles.map(item=><option key={item.name} value={item.name}>{item.name}</option>)}
        </select>
        {!action && <div className="v3-key-preview">
            {(['A','B','X','Y'] as const).map(key=><span key={key}>
                <b>{key}</b>{showBinding(controls.bindings[key]||controls.alternateBindings?.[key]||'')}
            </span>)}
        </div>}
        {action==='delete' && selected ? <>
            <p>Delete “{selected.name}” and remove its automatic assignments? This can’t be undone.</p>
            <div className="v3-actions">
                <button type="button" className={button} onClick={()=>setAction(null)}>Cancel</button>
                <button type="button" className={button} onClick={()=>{
                    save(items=>items.filter(item=>item.name!==selected.name))
                    select('',preferences.keyboardControls)
                }}>Confirm delete</button>
            </div>
        </> : action ? <>
            <label className="v3-setting">Profile name
                <input className="v3-field" autoFocus value={draft} maxLength={profileNameLimit} placeholder="e.g. Racing"
                    onChange={event=>setDraft(event.target.value)} onKeyDown={event=>{
                        if (event.key==='Enter' && !event.nativeEvent.isComposing) {event.preventDefault();submit()}
                        if (event.key==='Escape') {event.stopPropagation();setAction(null)}
                    }}/>
            </label>
            {draft && error && <small role="alert">{error}</small>}
            {action==='create' && <small className="v3-muted">Copies the current bindings and mouse settings.</small>}
            {target && canLink && <label><input type="checkbox" checked={link} onChange={event=>setLink(event.target.checked)}/> Load automatically for {targetLabel}</label>}
            <div className="v3-actions">
                <button type="button" className={primary} disabled={!!error} onClick={submit}>{action==='create'?'Create profile':'Save name'}</button>
                <button type="button" className={button} onClick={()=>setAction(null)}>Cancel</button>
            </div>
        </> : session ? <>
            <small className="v3-muted">{linked?'Loads automatically for '+targetLabel+' · '+linked.name
                : 'Choose a profile for this session or save your current bindings.'}</small>
            {dirty && <div className="v3-actions">
                <button type="button" className={primary} onClick={()=>{update(controls);setMessage('Profile updated for all linked games and consoles.')}}>Update profile</button>
                <button type="button" className={button} onClick={()=>select(selected.name,selected.controls)}>Undo changes</button>
                <small>Edits apply to this session until you update the profile.</small>
            </div>}
            {target && <div className="v3-actions">
                {selected && selected!==linked && canLink && <button className={button} type="button" disabled={!!dirty}
                    onClick={()=>{save(items=>assignProfile(items,target,selected.name));setMessage('')}}>Always use for {targetLabel}</button>}
                {linked && <button className={button} type="button" onClick={()=>{
                    save(items=>assignProfile(items,target,null))
                    setMessage('Automatic loading removed. Current session unchanged.')
                }}>Remove automatic profile</button>}
                {!canLink && <small>Remove an assignment in Controller settings to link another game.</small>}
            </div>}
        </> : <>
            <small className="v3-muted">{selected?'Changes save automatically for every game and Xbox linked to this profile.'
                : 'Create a profile to customise a game without changing your device defaults.'}</small>
            {selected && <>
                <div className="v3-actions">
                    <button type="button" className={button} onClick={()=>{setDraft(selected.name);setAction('rename')}}>Rename</button>
                    <button type="button" className={button} onClick={()=>setAction('delete')}>Delete profile</button>
                </div>
                {selected.targets.length ? <details>
                    <summary>Automatic assignments ({selected.targets.length})</summary>
                    {selected.targets.map(item=><div key={item.type+':'+item.id} className="v3-key-profile-header">
                        <span>{item.type==='cloud'?'Cloud Gaming':'Remote Play'} · {item.name||'Unnamed'}</span>
                        <button type="button" className={button} onClick={()=>save(items=>assignProfile(items,item,null))}>Unlink</button>
                    </div>)}
                </details> : <small>Assign this profile in stream setup or during play under Input.</small>}
            </>}
        </>}
        {!storageAvailable ? <small role="alert">Storage unavailable. Changes only last until this window closes.</small>
            : message && <small role="status">{message}</small>}
        {!action && <KeyboardBindings key={'edit-'+(selected?.name??'')} value={controls} onChange={value=>{
            setMessage('')
            if (session) session.onSelect(session.name,value)
            else update(value)
        }}/>}
        {!session && !action && <KeyboardInputTest key={'test-'+(selected?.name??'')} bindings={controls}/>}
    </section>
}
