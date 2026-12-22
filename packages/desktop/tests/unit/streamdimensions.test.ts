import {test} from 'node:test'
import assert from 'node:assert/strict'
import {streamDimensions} from '../../../player/src/client/lib/channel/message/dimensions'
import {createStreamingClient} from '../../../player/src/server/index'
import MessageChannel from '../../../player/src/client/lib/channel/message'

test('Remote Play 1440p advertises a QHD display to the Xbox service',async()=>{
    const client=createStreamingClient(async (_url,init)=>{
        const device=JSON.parse(new Headers(init?.headers).get('X-MS-Device-Info')!).dev
        assert.equal(device.os.name,'windows')
        assert.deepEqual(device.displayInfo.dimensions,{widthInPixels:2560,heightInPixels:1440})
        return Response.json({sessionPath:'/v5/sessions/home/qhd'},{status:202})
    })
    const config={type:'home' as const,id:'console',resolution:1440 as const,language:'en-GB',
        host:'https://uks.core.gssv-play-prodxhome.xboxlive.com'}
    await client.startStream({token:'test',market:'GB',language:'en-GB'},config)
})

test('V3 advertises consistent 720p, 1080p and 1440p dimensions and safe areas',()=>{
    assert.deepEqual(streamDimensions(720),{horizontal:1280,vertical:720,preferredWidth:1280,preferredHeight:720,safeAreaLeft:0,safeAreaTop:0,safeAreaRight:1280,safeAreaBottom:720,supportsCustomResolution:true})
    assert.deepEqual(streamDimensions(1440),{horizontal:2560,vertical:1440,preferredWidth:2560,preferredHeight:1440,safeAreaLeft:0,safeAreaTop:0,safeAreaRight:2560,safeAreaBottom:1440,supportsCustomResolution:true})
    assert.deepEqual(streamDimensions(1080),{horizontal:1920,vertical:1080,preferredWidth:1920,preferredHeight:1080,safeAreaLeft:0,safeAreaTop:0,safeAreaRight:1920,safeAreaBottom:1080,supportsCustomResolution:true})
})
test('unsupported or absent preferences preserve the existing 1080p default',()=>{
    for(const value of [undefined,null,0,2160,NaN,'720'])assert.deepEqual(streamDimensions(value),streamDimensions(1080))
})
test('V3 message handshake sends each session resolution without leaking a previous preference',()=>{
    for(const resolution of [720,1440,1080,undefined]){
        const sent:any[]=[]
        const transport={readyState:'open',send(data:Uint8Array){sent.push(JSON.parse(new TextDecoder().decode(data)))}}
        const player={requestedResolution:resolution,consoleController:false,_peerConnection:{createDataChannel:()=>transport},_channels:{control:{sendAuthorization(){}},input:{start(){}}}}
        const channel=new MessageChannel(player as any)
        channel.onMessage({data:JSON.stringify({type:'HandshakeAck'})} as MessageEvent)
        channel.onMessage({data:JSON.stringify({type:'HandshakeAck'})} as MessageEvent)
        const messages=sent.filter(item=>item.target==='/streaming/characteristics/dimensionschanged')
        assert.equal(messages.length,1)
        assert.deepEqual(JSON.parse(messages[0].content),streamDimensions(resolution))
    }
})
