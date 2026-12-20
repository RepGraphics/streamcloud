import {normalizeKeyboardController, type KeyboardController} from '../../player/src/client/lib/input/keyboardcontroller'
import type {WebSetupMode} from './websetup'

export type BindingTarget = {type:WebSetupMode; id:string; name:string}
export type KeyboardProfile = {name:string; controls:KeyboardController; targets:BindingTarget[]}
export const profileLimit=50
export const profileNameLimit=48
export const assignmentLimit=100

export function profileNameError(profiles:KeyboardProfile[],name:string,renaming?:string) {
    const label=name.trim()
    if (!label || label.length>profileNameLimit) return 'Enter a name up to '+profileNameLimit+' characters.'
    if (/^(device defaults|current bindings)$/i.test(label)) return 'Choose a different name from the built-in options.'
    if (profiles.some(item=>item.name!==renaming && item.name.toLowerCase()===label.toLowerCase())) return 'A profile already uses this name.'
    if (!renaming && profiles.length>=profileLimit) return 'Delete a profile before adding another.'
    return ''
}

function sameTarget(a:BindingTarget,b:Pick<BindingTarget,'id'|'type'>) {
    return a.type===b.type && a.id===b.id
}

export function assignedProfile(profiles:KeyboardProfile[],target:Pick<BindingTarget,'id'|'type'>) {
    return profiles.find(item=>item.targets.some(entry=>sameTarget(entry,target)))
}

export function assignProfile(profiles:KeyboardProfile[],target:BindingTarget,name:string|null) {
    if (name!==null && !profiles.some(item=>item.name===name)) return profiles
    return profiles.map(item=>{
        const targets=item.targets.filter(entry=>!sameTarget(entry,target))
        if (item.name===name) targets.push(target)
        return {...item,targets}
    })
}

export function normalizeKeyboardProfiles(value:unknown):KeyboardProfile[] {
    const profiles:KeyboardProfile[]=[]
    if (!Array.isArray(value)) return profiles
    const assigned=new Set<string>()
    for (const item of value.slice(0,profileLimit)) {
        if (typeof item?.name!=='string' || profileNameError(profiles,item.name)
            || !item.controls || typeof item.controls!=='object' || Array.isArray(item.controls)) continue
        const targets:BindingTarget[]=[]
        if (Array.isArray(item.targets)) for (const target of item.targets.slice(0,assignmentLimit)) {
            if (assigned.size>=assignmentLimit) break
            if ((target?.type!=='cloud' && target?.type!=='home') || typeof target.id!=='string'
                || !target.id.trim() || target.id.length>160) continue
            const key=target.type+':'+target.id
            if (assigned.has(key)) continue
            assigned.add(key)
            const name=typeof target.name==='string'?target.name.trim().slice(0,128):''
            targets.push({type:target.type,id:target.id,name})
        }
        profiles.push({name:item.name.trim(),controls:normalizeKeyboardController(item.controls),targets})
    }
    return profiles
}
