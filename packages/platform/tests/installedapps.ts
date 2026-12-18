import assert from 'node:assert/strict'
import {createOnDeviceRouter} from '../src/ondevice.js'
import SmartglassController from '../src/controller/smartglass.js'

const token = {uhs:'42', token:'fixture-token'}
const id = 'console:1'

describe('Xbox console library', () => {
    it('reads only the selected managed console without waking it and strips package identifiers', async () => {
        const requests: Request[] = []
        const entry = {instanceId:'private-id',name:'Race',titleId:45,contentType:'Game',storageDeviceId:'internal',
            sizeInBytes:2000,lastActiveTime:'2026-01-01T12:00:00Z',aumid:'private-aumid'}
        const caller = createOnDeviceRouter(async (input, init) => {
            requests.push(new Request(input, init))
            return requests.length === 1 ? Response.json({result:[{id,remoteManagementEnabled:true,powerState:'ConnectedStandby'}]})
                : Response.json({result:[entry,entry,{...entry,storageDeviceId:'external'},
                    {name:'Pack',contentType:'Dlc',isGame:true,sizeInBytes:-5},
                    {name:'TV',isGame:false,lastActiveTime:'bad',titleId:0},null,{name:'Unknown'}]})
        }).createCaller({})
        const result = await caller.smartglass_installed_apps({token,id})
        assert.deepEqual(requests.map(request => request.url),[
            'https://xccs.xboxlive.com/lists/devices?queryCurrentDevice=false&includeStorageDevices=true',
            'https://xccs.xboxlive.com/lists/installedApps?deviceId=console%3A1',
        ])
        for (const request of requests) {
            assert.equal(request.method,'GET')
            assert.equal(request.redirect,'error')
            assert.equal(request.headers.get('authorization'),'XBL3.0 x=42;fixture-token')
            assert.equal(request.headers.get('skillplatform'),'RemoteManagement')
            assert.equal(request.headers.get('x-xbl-contract-version'),'4')
        }
        assert.deepEqual(result.map(item => item.kind),['game','game','addon','app'])
        assert.deepEqual(result[0],{name:'Race',kind:'game',titleId:'45',bytes:2000,drive:'internal',lastActive:Date.parse(entry.lastActiveTime)})
        assert.equal(result[2].bytes,undefined)
        assert.equal(result[3].titleId,undefined)
        assert.equal(result[3].lastActive,undefined)
        assert.ok(!JSON.stringify(result).includes('private'))
    })

    it('rejects malformed IDs, unknown consoles and disabled management before listing packages', async () => {
        let calls = 0
        const caller = createOnDeviceRouter(async () => {
            calls++
            return Response.json({result:[{id,remoteManagementEnabled:false}]})
        }).createCaller({})
        await assert.rejects(caller.smartglass_installed_apps({token,id:'id&other=1'}), {code:'BAD_REQUEST'})
        await assert.rejects(caller.smartglass_installed_apps({token,id}))
        await assert.rejects(caller.smartglass_installed_apps({token,id:'unknown'}))
        assert.equal(calls,2)
    })

    it('separates an empty library from errors and propagates cancellation', async () => {
        const service = (body: unknown) => new SmartglassController(async input => Response.json(String(input).includes('/devices?')
            ? {result:[{id,remoteManagementEnabled:true}]} : body))
        assert.deepEqual(await service({result:[]}).getInstalledApps(token,id),[])
        await assert.rejects(service({private:'error'}).getInstalledApps(token,id), {message:'Xbox installed games and apps are unavailable'})
        await assert.rejects(service({result:[]}).getInstalledApps(token,id,AbortSignal.abort()), {name:'AbortError'})
    })
})
