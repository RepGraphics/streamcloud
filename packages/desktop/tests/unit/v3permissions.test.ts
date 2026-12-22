import {test} from 'node:test'
import assert from 'node:assert/strict'
import {allowRendererPermission} from '../../../desktop-v3/main/permissions'

const frame={isMainFrame:true,requestingUrl:'app://./consoles/'}
const trusted=(url:string)=>url===frame.requestingUrl

test('the main app can use playback controls, clipboard writes and microphone audio',()=>{
    for(const permission of ['fullscreen','pointerLock','clipboard-sanitized-write']){
        assert.equal(allowRendererPermission(permission,frame,trusted),true)
    }
    assert.equal(allowRendererPermission('media',{...frame,mediaType:'audio'},trusted),true)
    assert.equal(allowRendererPermission('media',{...frame,mediaTypes:['audio']},trusted),true)
})

test('reject unknown capabilities, video capture, foreign origins and subframes',()=>{
    for(const permission of ['clipboard-read','fileSystem','notifications','usb','geolocation','unknown']){
        assert.equal(allowRendererPermission(permission,frame,trusted),false)
    }
    for(const details of [{},{mediaType:'unknown'},{mediaType:'video'},{mediaTypes:[]},{mediaTypes:['audio','video']}]){
        assert.equal(allowRendererPermission('media',{...frame,...details},trusted),false)
    }
    for(const details of [{isMainFrame:false},{requestingUrl:undefined},{requestingUrl:'https://example.com/'}]){
        assert.equal(allowRendererPermission('media',{...frame,...details,mediaTypes:['audio']},trusted),false)
        assert.equal(allowRendererPermission('fullscreen',{...frame,...details},trusted),false)
    }
})
