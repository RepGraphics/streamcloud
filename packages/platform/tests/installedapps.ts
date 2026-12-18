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

    it('rejects command errors inside successful HTTP responses without leaking Xbox messages', async () => {
        const service = new SmartglassController(async (_,init) => init?.method === 'POST'
            ? Response.json({status:{errorCode:'Denied',errorMessage:'private'}})
            : Response.json({result:[{id,remoteManagementEnabled:true,powerState:'On'}]}))
        await assert.rejects(service.powerOffConsole(token,id),{message:'Xbox rejected the command'})
    })

    it('revalidates a single game copy and rejects stale, cross-console and ambiguous removals', async () => {
        const game = {name:'Race',storageDeviceId:'internal',contentType:'Game',instanceId:'{12345678-1234-1234-1234-123456789012}#12345678-1234-1234-1234-123456789012',oneStoreProductId:'ABCD12345678'}
        let rows = [game]
        let powerState = 'On'
        const commands: any[] = []
        const caller = createOnDeviceRouter(async (input,init) => {
            const request = new Request(input,init)
            if (request.method === 'POST') {
                assert.equal(request.url,'https://xccs.xboxlive.com/commands')
                commands.push(await request.json())
                return new Response(null,{status:202})
            }
            return Response.json({result:request.url.includes('/devices?')
                ? [id,'other'].map(id => ({id,remoteManagementEnabled:true,powerState})) : rows})
        }).createCaller({})
        const [title] = await caller.smartglass_installed_apps({token,id})
        assert.ok(title.gameKey && !JSON.stringify(title).includes('{12345678-1234-1234-1234-123456789012}#12345678-1234-1234-1234-123456789012'))
        const remove = {action:'uninstall' as const, gameKey:title.gameKey}
        const launch = {action:'launch' as const, gameKey:title.gameKey}
        const install = {action:'install' as const, productId:game.oneStoreProductId}
        assert.equal(await caller.smartglass_manage_game({token,id,game:install}),'installed')
        assert.equal(await caller.smartglass_manage_game({token,id:'other',game:remove}),'changed')
        await assert.rejects(caller.smartglass_manage_game({token,id,game:{...install,productId:'bad,product'}}))
        rows = [game,{...game,storageDeviceId:'usb'}]
        assert.equal(await caller.smartglass_manage_game({token,id,game:remove}),'changed')
        rows = [{...game,storageDeviceId:'usb'}]
        assert.equal(await caller.smartglass_manage_game({token,id,game:remove}),'changed')
        rows = [game]
        powerState = 'Standby'
        assert.equal(await caller.smartglass_manage_game({token,id,game:launch}),'unavailable')
        assert.equal(await caller.smartglass_power_off_console({token,id}),'already-off')
        powerState = 'Unknown'
        assert.equal(await caller.smartglass_wake_console({token,id}),'unavailable')
        powerState = 'On'
        assert.equal(await caller.smartglass_manage_game({token,id,game:launch}),'sent')
        assert.equal(await caller.smartglass_manage_game({token,id,game:remove}),'sent')
        rows = []
        assert.equal(await caller.smartglass_manage_game({token,id,game:install}),'sent')
        assert.deepEqual(commands.map(item=>[item.type,item.command,item.linkedXboxId,item.parameters]),[
            ['Shell','ActivateApplicationWithOneStoreProductId',id,[{oneStoreProductId:game.oneStoreProductId}]],
            ['Shell','UninstallPackage',id,[{instanceId:'{12345678-1234-1234-1234-123456789012}#12345678-1234-1234-1234-123456789012'}]],
            ['Shell','InstallPackages',id,[{bigCatIdList:game.oneStoreProductId}]],
        ])
    })
})
