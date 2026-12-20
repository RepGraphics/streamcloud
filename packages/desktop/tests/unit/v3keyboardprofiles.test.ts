import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bindKeyboardAction,mouseKeyboardPreset} from '../../../player/src/client/lib/input/keyboardcontroller'
import {assignProfile,assignedProfile,normalizeKeyboardProfiles,profileNameError,profileLimit,assignmentLimit} from '../../../desktop-v3/shared/keyboardprofiles'
import {applyPortableStreamPreferences,normalizeStreamPreferences,portableStreamPreferences} from '../../../desktop-v3/shared/streampreferences'
import {emptyWebSetupPresets,rememberWebSetup,resolveWebSetup} from '../../../desktop-v3/renderer/utils/websetuppresets'

const game={type:'cloud' as const,id:'one',name:'Rally'}
const xbox={...game,type:'home' as const,name:'Family Xbox'}
const controls=bindKeyboardAction({...mouseKeyboardPreset(),verticalSensitivity:2.5,rawMouse:true},'A','KeyF','alternate')
const saved={name:'Race',controls,targets:[game]}

test('a profile loads by stream kind and stable ID, leaving quality, controller settings and other games alone',()=>{
    const preferences=normalizeStreamPreferences(JSON.parse(JSON.stringify({
        keyboardProfiles:[saved],targetSetups:[{...game,setup:{keyboard:false,resolution:720,volume:.25,vibration:false}}],
    })))
    const presets=rememberWebSetup(emptyWebSetupPresets(),'cloud',{bitrate:4096})
    const resolved=resolveWebSetup('cloud',preferences,presets,game.id)
    assert.equal(resolved.bindingProfile,'Race')
    assert.equal(resolved.keyboard,true)
    assert.deepEqual(resolved.keyboardControls,controls)
    assert.equal(resolved.resolution,720)
    assert.equal(resolved.volume,.25)
    assert.equal(resolved.vibration,false)
    assert.equal(resolveWebSetup('cloud',preferences,presets,'two').keyboard,false)
    assert.equal(resolveWebSetup('cloud',preferences,presets,'two').bitrate,4096)
    assert.equal(resolveWebSetup('home',preferences,presets,xbox.id).keyboard,false)
    assert.equal(preferences.keyboardControls.bindings.A,'Enter')
})

test('reassignment and unlinking keep other targets intact and respect a directly paired controller',()=>{
    const profiles=normalizeKeyboardProfiles([saved,{name:'Second',controls:{}}])
    const linked=assignProfile(profiles,xbox,'Race')
    const changed=assignProfile(linked,game,'Second')
    assert.equal(assignedProfile(changed,game)?.name,'Second')
    assert.equal(assignedProfile(changed,xbox)?.name,'Race')
    assert.equal(assignedProfile(linked,game)?.name,'Race')
    assert.equal(assignedProfile(assignProfile(changed,game,null),game),undefined)
    assert.equal(assignedProfile(assignProfile(changed,game,'Missing'),game)?.name,'Second')
    const prefs=normalizeStreamPreferences({keyboardProfiles:changed})
    assert.equal(resolveWebSetup('home',prefs,emptyWebSetupPresets(),xbox.id).keyboard,true)
    const paired=resolveWebSetup('home',{...prefs,consolePaired:true},emptyWebSetupPresets(),xbox.id)
    assert.equal(paired.keyboard,false)
    assert.equal(paired.bindingProfile,undefined)
})

test('local profiles and assignments survive imports without leaking through portable settings',()=>{
    const local=normalizeStreamPreferences({keyboardProfiles:[saved]})
    const backup=portableStreamPreferences(local)
    assert.equal('keyboardProfiles' in backup,false)
    const imported=normalizeStreamPreferences({keyboardProfiles:[{...saved,name:'Foreign'}],volume:.25})
    assert.deepEqual(applyPortableStreamPreferences(imported,local).keyboardProfiles,[saved])
    assert.deepEqual(normalizeStreamPreferences({}).keyboardProfiles,[])
})

test('profile storage normalizes bindings, rejects ambiguous names and bounds assignments',()=>{
    const entries=normalizeKeyboardProfiles([null,{...saved,name:' '},{...saved,name:' Race '},{...saved,name:'race'},
        {name:'Other',controls:{bindings:{A:'Escape'},sensitivity:10},targets:[null,game,xbox,{...xbox,id:''}]}])
    assert.equal(entries.length,2)
    assert.equal(entries[0].name,'Race')
    assert.deepEqual(entries[1].targets,[xbox])
    assert.equal(entries[1].controls.bindings.A,'Enter')
    assert.equal(entries[1].controls.sensitivity,4)
    assert.ok(profileNameError(entries,'RACE'))
    assert.equal(profileNameError(entries,'RACE','Race'),'')
    const many=Array.from({length:assignmentLimit+1},(_,i)=>({...game,id:String(i)}))
    const limited=normalizeKeyboardProfiles(many.map(target=>({...saved,name:target.id,targets:many})))
    assert.equal(limited.length,profileLimit)
    assert.equal(limited.flatMap(item=>item.targets).length,assignmentLimit)
})
