import assert from 'node:assert/strict'
import {createOnDeviceRouter} from '../src/ondevice.js'
import {recentPlayers} from '../src/controller/recentplayers.js'

const token = {uhs: '42', token: 'fixture-token'}

describe('Xbox recent players', () => {
    it('uses the signed-in PeopleHub list and limits the output to distinct player cards', async () => {
        const requests: Request[] = []
        const person = {xuid:'101', gamertag:'Nova', gamerScore:'4200', displayPicRaw:null, realName:'Private'}
        const caller = createOnDeviceRouter(async (input, init) => {
            requests.push(new Request(input, init))
            return Response.json({people:[
                person, person, {...person,xuid:'102',detail:{blocked:true}}, {...person,xuid:'invalid'},
                {...person,xuid:'103',isQuarantined:true}, {...person,xuid:'104',gamertag:' '},
                {xuid:'105',gamertag:'Sky',presenceState:'Online',presenceText:'Home',gamerScore:'invalid'},
            ]})
        }).createCaller({})
        const result = await caller.profile_get_recent_players(token)
        assert.deepEqual(JSON.parse(JSON.stringify(result)), [
            {xuid:'101',gamertag:'Nova',gamerScore:4200},
            {xuid:'105',gamertag:'Sky',presenceState:'Online',presenceText:'Home'},
        ])
        await assert.rejects(caller.profile_get_recent_players({...token,uhs:'bad'}), {code:'BAD_REQUEST'})
        assert.equal(requests.length,1)
        const [request] = requests
        assert.equal(request.url, 'https://peoplehub.xboxlive.com/users/me/people/recentplayers?maxItems=50')
        assert.equal(request.headers.get('authorization'), 'XBL3.0 x=42;fixture-token')
        assert.equal(request.headers.get('x-xbl-contract-version'), '2')
        assert.equal(request.method, 'GET')
        assert.equal(request.redirect, 'error')
    })

    it('bounds responses and keeps errors private', async () => {
        const people = Array.from({length:60}, (_, i) => ({xuid:String(i+1),gamertag:'Player'}))
        assert.equal((await recentPlayers(async () => Response.json({people}),token)).length,50)
        assert.deepEqual(await recentPlayers(async () => Response.json({people:[]}),token),[])
        await assert.rejects(recentPlayers(async () => {throw Error('private')},token), {message:'Xbox recent players are unavailable'})
        await assert.rejects(recentPlayers(async () => Response.json({}),token), {message:'Xbox recent players are unavailable'})
        await assert.rejects(recentPlayers(async () => Response.json({people}),token,AbortSignal.abort()), {name:'AbortError'})
    })
})
