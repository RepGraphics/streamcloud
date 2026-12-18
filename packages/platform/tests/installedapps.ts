import assert from 'node:assert/strict'
import {createOnDeviceRouter} from '../src/ondevice.js'
import SmartglassController from '../src/controller/smartglass.js'

const token = {uhs:'42', token:'fixture-token'}
const id = 'console:1'

describe('Xbox console library', () => {
    it('resolves split Xbox instance IDs per drive and rechecks the selected copy before removal',async()=>{
        const internal='12345678-1234-1234-1234-123456789012'
        const external='ABCDEF01-2345-6789-ABCD-EF0123456789'
        const uniqueId='12345678-AAAA-BBBB-CCCC-123456789012'
        const game={name:'Race',contentType:'Game',uniqueId,storageDeviceId:internal}
        const second={...game,storageDeviceId:external}
        let rows:unknown[]=[game,second,{...game,uniqueId:'22222222-2222-2222-2222-222222222222'}]
        const writes:any[]=[]
        const caller=createOnDeviceRouter(async(input,init)=>{
            const request=new Request(input,init)
            if(request.method==='POST'){
                writes.push(await request.json())
                return new Response(null,{status:202})
            }
            return Response.json({result:request.url.includes('/devices?') ? [{id,remoteManagementEnabled:true}] : rows})
        }).createCaller({})
        const titles=await caller.smartglass_installed_apps({token,id})
        assert.equal(titles.length,3)
        assert.equal(new Set(titles.map(item=>item.gameKey)).size,3)
        assert.ok(titles[1].gameKey && !JSON.stringify(titles).includes(uniqueId))
        const remove={action:'uninstall' as const,gameKey:titles[1].gameKey}
        rows=[game]
        assert.equal(await caller.smartglass_manage_game({token,id,game:remove}),'changed')
        rows=[game,second]
        assert.equal(await caller.smartglass_manage_game({token,id,game:remove}),'sent')
        assert.equal(writes.length,1)
        assert.equal(writes[0].command,'UninstallPackage')
        assert.deepEqual(writes[0].parameters,[{instanceId:'{'+external+'}#'+uniqueId}])
        rows=[{...game,uniqueId:undefined},{...game,storageDeviceId:undefined},
            {...game,uniqueId:'not-a-guid'},{...game,storageDeviceId:'untrusted'},
            {...game,uniqueId:'00000000-0000-0000-0000-000000000000'},
            {...game,instanceId:'bad id'},{...game,contentType:'Dlc'}]
        assert.ok((await caller.smartglass_installed_apps({token,id})).every(title=>!title.gameKey))
    })

    it('can uninstall one identified game without drive metadata and checks the matching Xbox operation',async()=>{
        let writes=0, checks=0
        const opId='12345678-1234-1234-1234-123456789012'
        const instanceId='{A1B2C3}#Example.Game!App'
        const caller=createOnDeviceRouter(async(input,init)=>{
            const request=new Request(input,init)
            const path=new URL(request.url).pathname
            if(path==='/lists/devices')return Response.json({result:[{id,remoteManagementEnabled:true}]})
            if(path==='/lists/installedApps')return Response.json({result:[{instanceId,name:'Race',contentType:'Game',oneStoreProductId:'ABCD12345678'}]})
            if(path==='/commands'){
                writes++
                assert.deepEqual((await request.json()).parameters,[{instanceId}])
                return Response.json({status:{errorCode:'OK'},opId})
            }
            assert.equal(path,'/opStatus')
            assert.equal(request.headers.get('x-xbl-opid'),opId)
            assert.equal(request.headers.get('x-xbl-deviceid'),id)
            assert.equal(request.headers.get('x-xbl-contract-version'),'3')
            assert.equal(request.method,'GET')
            return Response.json({opStatusList:[
                {opId:'other',command:'UninstallPackage',operationStatus:'Completed',succeeded:true},
                {opId,command:'UninstallPackage',operationStatus:++checks===1?'Pending':'Completed',succeeded:false},
            ]})
        }).createCaller({})
        const [title]=await caller.smartglass_installed_apps({token,id})
        assert.ok(title.gameKey)
        assert.equal(title.productId,'ABCD12345678')
        assert.equal(await caller.smartglass_manage_game({token,id,game:{action:'uninstall',gameKey:title.gameKey}}),'rejected')
        assert.equal(checks,2)
        assert.equal(writes,1)
    })

    it('retrieves console Game Pass IDs independently of account permissions',async()=>{
        const caller=createOnDeviceRouter(async(input,init)=>{
            const request=new Request(input,init)
            const url=new URL(request.url)
            assert.equal(url.origin+url.pathname,'https://catalog.gamepass.com/sigls/v2')
            assert.equal(request.headers.has('authorization'),false)
            assert.equal(url.searchParams.get('market'),'GB')
            return Response.json([{siglId:url.searchParams.get('id')},{id:'AAAA11112222'},{id:'aaaa11112222'},{id:'bad'}])
        }).createCaller({})
        assert.deepEqual(await caller.gamepass_console_catalog({market:'GB',language:'en-GB'}),['AAAA11112222'])
    })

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
