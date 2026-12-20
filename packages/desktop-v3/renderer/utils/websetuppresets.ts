import {preferredControllerProfile,preferredStreamQuality,type StreamPreferences} from '../../shared/streampreferences'
import {assignedProfile} from '../../shared/keyboardprofiles'
import {findTargetSetup,snapshotWebSetup,type WebSetupMode,type WebSetupPreferences} from '../../shared/websetup'

export {snapshotWebSetup,type WebSetupMode,type WebSetupPreferences} from '../../shared/websetup'
export type WebSetupPresets=Record<WebSetupMode,WebSetupPreferences|null>
export const emptyWebSetupPresets=():WebSetupPresets=>({home:null,cloud:null})
export function rememberWebSetup(current:WebSetupPresets,mode:WebSetupMode,value:unknown):WebSetupPresets{
    return {...current,[mode]:snapshotWebSetup(mode,value)}
}
export function forgetWebSetup(current:WebSetupPresets,mode:WebSetupMode):WebSetupPresets{
    return {...current,[mode]:null}
}

export function deviceWebSetup(mode:WebSetupMode,preferences:StreamPreferences){
    return snapshotWebSetup(mode,{
        ...preferredStreamQuality(preferences,mode),
        profile:preferredControllerProfile(preferences),
        vibration:preferences.vibration,touch:preferences.touch,keyboard:preferences.keyboard,keyboardControls:preferences.keyboardControls,
        multipleControllers:preferences.multipleControllers,consolePaired:preferences.consolePaired,
        volume:preferences.volume,showStats:preferences.showStats,filters:preferences.videoFilters,videoUpscale:preferences.videoUpscale,
    })
}
export function resolveWebSetup(mode:WebSetupMode,preferences:StreamPreferences,remembered:WebSetupPresets,id?:string):WebSetupPreferences & {bindingProfile?:string}{
    const saved=id?findTargetSetup(preferences.targetSetups,mode,id):undefined
    const setup=saved??remembered[mode]
    const base=setup?snapshotWebSetup(mode,{videoUpscale:preferences.videoUpscale,keyboardControls:preferences.keyboardControls,...setup}):deviceWebSetup(mode,preferences)
    const linked=id && !base.consolePaired && assignedProfile(preferences.keyboardProfiles,{type:mode,id})
    return linked ? {...base,keyboard:true,keyboardControls:linked.controls,bindingProfile:linked.name} : base
}
