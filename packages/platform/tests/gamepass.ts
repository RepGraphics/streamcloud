import assert from 'node:assert/strict'
import GamePassController from '../src/controller/gamepass.js'
import {createOnDeviceRouter} from '../src/ondevice.js'

describe('Microsoft game licences',()=>{
    const owned={productId:'aaaa12345678',productKind:'Game',acquisitionType:'Single',sharingSource:'None',status:'Active'}
    function library(page:(body:any)=>unknown) {
        return createOnDeviceRouter(async(input,init)=>{
            const request=new Request(input,init)
            assert.equal(request.redirect,'error')
            assert.equal(request.method,'POST')
            const body=await request.json()
            if(request.url==='https://user.auth.xboxlive.com/user/authenticate'){
                assert.equal(body.Properties.RpsTicket,'d=sign-in')
                return Response.json({Token:'signed-in'})
            }
            if(request.url==='https://xsts.auth.xboxlive.com/xsts/authorize'){
                assert.equal(body.RelyingParty,'http://licensing.xboxlive.com')
                return Response.json({Token:'licensing',DisplayClaims:{xui:[{uhs:'77'}]}})
            }
            assert.equal(request.url,'https://collections.mp.microsoft.com/v8.0/collections/b2bLicensePreview')
            assert.equal(request.headers.get('authorization'),'XBL3.0 x=77;licensing')
            assert.deepEqual(body.entitlementFilters,['*:Game'])
            assert.equal(body.maxPageSize,100)
            return Response.json(page(body))
        }).createCaller({})
    }
    it('paginates active game licences, excludes temporary access and only returns distinct Store IDs',async()=>{
        const excluded=[{status:'Expired'},{status:'Revoked'},{acquisitionType:'Recurring'},{acquisitionType:'Conditional'},
            {trialData:{isTrial:true}},{trialData:{isInTrialPeriod:true}},{sharingSource:'Family'},{quantity:0},{productKind:'Durable'}]
        const caller=library(body=>body.continuationToken==='private-cursor' ?
            {items:[owned,{...owned,productId:'BBBB12345678',trialData:{isTrial:false},quantity:1}]} :
            {items:[{...owned,id:'private-id'},...excluded.map(change=>({...owned,productId:'CCCC12345678',...change}))],
                continuationToken:'private-cursor'})
        assert.deepEqual(await caller.gamepass_owned_games({accessToken:'sign-in'}),['AAAA12345678','BBBB12345678'])
    })
    it('rejects incomplete pages and repeated cursors without reporting an empty or partial library',async()=>{
        for(const data of [{items:[owned],continuationToken:'loop'},{error:'sensitive'}]) {
            await assert.rejects(library(()=>data).gamepass_owned_games({accessToken:'sign-in'}),
                {message:'Xbox game licences unavailable.'})
        }
        assert.deepEqual(await library(()=>({items:[]})).gamepass_owned_games({accessToken:'sign-in'}),[])
    })
})

describe('Cloud Gaming catalog metadata', () => {
    it('looks up public artwork when Xbox omits the market', async () => {
        const catalog = new GamePassController(async (input, init) => {
            const request = new Request(input, init)
            const url = new URL(request.url)
            assert.equal(url.origin, 'https://catalog.gamepass.com')
            assert.equal(url.pathname, '/v3/products')
            assert.equal(url.searchParams.get('market'), 'GB')
            assert.equal(url.searchParams.get('language'), 'en-gb')
            assert.equal(request.headers.has('authorization'), false)
            assert.deepEqual(await request.json(), {Products: ['9NNX1VVR3KNQ']})
            return Response.json({Products: {}})
        })
        await catalog.resolveTitles({token: 'fixture-token', market: '', language: 'en-GB'}, ['9NNX1VVR3KNQ'])
    })

    it('keeps a valid Xbox market and handles a missing language', async () => {
        const catalog = new GamePassController(async input => {
            const url = new URL(String(input))
            assert.equal(url.searchParams.get('market'), 'CA')
            assert.equal(url.searchParams.get('language'), 'en-us')
            return Response.json({Products: {}})
        })
        await catalog.resolveTitles({token: 'fixture-token', market: ' ca ', language: ''}, ['9NNX1VVR3KNQ'])
        await assert.rejects(catalog.resolveTitles({token: '', market: 'GB', language: 'en-gb'}, ['9NNX1VVR3KNQ']), {code: 'UNAUTHORIZED'})
    })
})
