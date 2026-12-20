import assert from 'node:assert/strict'
import AchievementsController from '../src/controller/achievements.js'
import {appRouter} from '../src/trpc.js'

const account={xuid:'1234567890123456',token:{uhs:'42',token:'fixture-token'}}

describe('Xbox achievement history',()=>{
    it('exposes a single valid objective counter without leaking secret requirements',async()=>{
        const counter={current:'3',target:'10'}
        const rows=[[counter],[counter,counter],[{...counter,current:'11'}],[{...counter,target:'0'}],
            [counter],[counter],[{current:0,target:5}],[{...counter,current:'not a number'}]]
        const client=new AchievementsController(async()=>Response.json({achievements:rows.map((requirements,index)=>({
            id:String(index),progression:{requirements},isSecret:index===4,progressState:index===5?'Achieved':'InProgress',
        }))}))
        const result=await client.details({...account,titleId:'1234'})
        assert.deepEqual(result.items.map(item=>item.progress),[{current:3,target:10},undefined,undefined,undefined,
            undefined,undefined,{current:0,target:5},undefined])
    })

    it('returns progress only for visible games with consistent counts',async()=>{
        const achievement={currentAchievements:8,totalAchievements:20,currentGamerscore:300,totalGamerscore:1000}
        const game={type:'Game',titleId:'1',name:'Race',displayImage:'art',achievement,
            titleHistory:{visible:true,lastTimePlayed:'2026-03-03T12:00:00Z'}}
        const service=new AchievementsController(async()=>Response.json({titles:[
            game,{...game,titleId:'2',achievement:{...achievement,currentAchievements:21}},
            {...game,titleId:'3',titleHistory:{...game.titleHistory,visible:false}},
        ]}))
        const result=await service.artwork(account)
        assert.deepEqual(result.map(t=>t.progress),[achievement,undefined,undefined])
    })

    it('requests only playtime and discards unrelated, missing and invalid stats',async()=>{
        const stat={xuid:account.xuid,name:'MinutesPlayed',titleid:'1',value:'125'}
        const service=new AchievementsController(async(input,init)=>{
            const request=new Request(input,init)
            assert.equal(request.url,'https://userstats.xboxlive.com/batch')
            assert.equal(request.method,'POST')
            assert.equal(request.headers.get('x-xbl-contract-version'),'2')
            assert.deepEqual(await request.json(),{arrangebyfield:'xuid',xuids:[account.xuid],
                stats:['1','2','3'].map(titleid=>({titleid,name:'MinutesPlayed'}))})
            return Response.json({statlistscollection:[{arrangebyfieldid:account.xuid,stats:[
                stat,{...stat,titleid:'2',value:'0'},{...stat,titleid:'4'},
                {...stat,titleid:'3',value:''},{...stat,titleid:'3',value:-1},
                {...stat,titleid:'3',xuid:'222'},{...stat,titleid:'3',name:'Other'},
            ]}]})
        })
        assert.deepEqual(await service.playtime({...account,titleIds:['1','2','2','3']}),{'1':125,'2':0})
        const caller=appRouter.createCaller({})
        for(const titleIds of [[],['bad'],Array(13).fill('1')])
            await assert.rejects(caller.xbox_playtime({...account,titleIds}),{code:'BAD_REQUEST'})
    })

    it('encodes pagination and keeps locked secret details out of the response',async()=>{
        const requests: URL[]=[]
        const achievements=new AchievementsController(async(input,init)=>{
            const request=new Request(input,init)
            const url=new URL(request.url)
            requests.push(url)
            assert.equal(url.origin,'https://achievements.xboxlive.com')
            assert.equal(request.headers.get('authorization'),'XBL3.0 x=42;fixture-token')
            assert.equal(request.headers.get('x-xbl-contract-version'),'2')
            assert.equal(url.searchParams.get('maxItems'),'50')
            if(url.pathname.endsWith('/history/titles')){
                assert.equal(url.searchParams.get('continuationToken'),'cursor+&/')
                return Response.json({titles:[{titleId:1234,name:'Fixture game',earnedAchievements:'2'}],pagingInfo:{continuationToken:'next'}})
            }
            assert.equal(url.searchParams.get('titleid'),'1234')
            return Response.json({achievements:[
                {id:'1',name:'Hidden name',isSecret:true,progressState:'NotStarted',lockedDescription:'Hidden description',rewards:[{type:'Gamerscore',value:'10'}]},
                {id:'2',name:'Unlocked title',isSecret:true,progressState:'Achieved',description:'Earned detail',
                    progression:{timeUnlocked:'2024-01-02T03:04:05.000Z'},rewards:[{type:'Gamerscore',value:'20'}]},
                {id:'3',name:'Missing unlock time',progressState:'Achieved',progression:{timeUnlocked:'not-a-date'}},
            ]})
        })

        const games=await achievements.games({...account,continuationToken:'cursor+&/'})
        assert.equal(games.next,'next')
        assert.equal(games.items[0].titleId,'1234')
        assert.equal(games.items[0].earnedAchievements,2)
        const details=await achievements.details({...account,titleId:'1234',orderBy:'UnlockTime'})
        assert.deepEqual(details.items.map(item=>[item.name,item.unlocked,item.gamerscore]),[
            ['Secret achievement',false,undefined],['Unlocked title',true,20],['Missing unlock time',true,undefined],
        ])
        assert.equal(details.items[1].unlockedAt,Date.parse('2024-01-02T03:04:05.000Z'))
        assert.equal(details.items[2].unlockedAt,undefined)
        assert.equal(requests[1].searchParams.get('orderBy'),'UnlockTime')
        assert.equal(details.items[1].description,'Earned detail')
        assert.equal(JSON.stringify(details).includes('Hidden'),false)
        assert.equal(requests.length,2)
    })

    it('bounds each page and omits invalid entries and oversized cursors',async()=>{
        const titles=Array.from({length:60},(_,i)=>({titleId:i+1,name:`Game ${i+1}`}))
        const achievements=new AchievementsController(async()=>Response.json({
            titles:[{titleId:'invalid',name:'Invalid'},...titles],pagingInfo:{continuationToken:'x'.repeat(4097)},
        }))
        const result=await achievements.games(account)
        assert.equal(result.items.length,49)
        assert.equal(result.items.at(-1)?.titleId,'49')
        assert.equal(result.next,undefined)
    })

    it('looks up artwork from TitleHub without depending on achievement history to include images',async()=>{
        const achievements=new AchievementsController(async(input,init)=>{
            const request=new Request(input,init)
            assert.equal(request.url,'https://titlehub.xboxlive.com/users/xuid(1234567890123456)/titles/titlehistory/decoration/image,achievement')
            assert.equal(request.headers.get('authorization'),'XBL3.0 x=42;fixture-token')
            return Response.json({titles:[
                {titleId:1234,displayImage:'http://store-images.microsoft.com/image/title',images:[
                    {type:'Screenshot',url:'https://store-images.microsoft.com/image/screenshot'},
                    {type:'Tile',url:'http://store-images.s-microsoft.com/image/tile'},
                ]},
                {titleId:'1235',images:[{type:'BoxArt',url:'https://store-images.microsoft.com/image/box'}]},
                {titleId:'not-an-id',displayImage:'http://store-images.microsoft.com/image/other'},
                {titleId:'1236',images:null},
            ]})
        })
        assert.deepEqual(await achievements.artwork(account),[
            {titleId:'1234',urls:['http://store-images.microsoft.com/image/title','http://store-images.s-microsoft.com/image/tile']},
            {titleId:'1235',urls:['https://store-images.microsoft.com/image/box']},
        ])
    })

    it('separates visible game play dates from artwork and ignores private or invalid activity',async()=>{
        const lastTimePlayed = '2026-02-02T10:30:00.000Z'
        const game = {type:'Game',name:' Example ',titleHistory:{visible:true,lastTimePlayed}}
        const landscape = 'https://store-images.microsoft.com/image/title'
        const achievements = new AchievementsController(async()=>Response.json({titles:[
            {...game,titleId:'1',images:[{type:'Hero',url:'fallback'},{type:'TitledHeroArt',url:landscape}]},
            {...game,titleId:2},
            {...game,titleId:'3',titleHistory:{visible:false,lastTimePlayed},displayImage:'tile'},
            {...game,titleId:'4',type:'App'},
            {...game,titleId:'5',titleHistory:{visible:true,lastTimePlayed:'invalid'}},
            {...game,titleId:'6',titleHistory:{lastTimePlayed}},
            {...game,titleId:'7',name:' '},
        ]}))
        const played = {name:'Example',at:Date.parse(lastTimePlayed)}
        assert.deepEqual(await achievements.artwork(account),[
            {titleId:'1',urls:[],landscape,played},
            {titleId:'2',urls:[],played},
            {titleId:'3',urls:['tile']},
        ])
    })

    it('rejects malformed RPC credentials, titles, and cursors',async()=>{
        const caller=appRouter.createCaller({})
        await assert.rejects(caller.achievements_get_games({...account,xuid:'../'}),{code:'BAD_REQUEST'})
        await assert.rejects(caller.achievements_get_artwork({...account,xuid:'../'}),{code:'BAD_REQUEST'})
        await assert.rejects(caller.achievements_get_games({...account,continuationToken:'x'.repeat(4097)}),{code:'BAD_REQUEST'})
        await assert.rejects(caller.achievements_get_games({...account,token:{uhs:'bad',token:'fixture-token'}}),{code:'BAD_REQUEST'})
        await assert.rejects(caller.achievements_get_title({...account,titleId:'1&maxItems=1000'}),{code:'BAD_REQUEST'})
    })

    it('honours cancellation and redacts upstream failures',async()=>{
        let requests=0
        const achievements=new AchievementsController(async()=>{
            requests++
            throw Error('upstream details')
        })
        const controller=new AbortController()
        controller.abort()
        await assert.rejects(achievements.games(account,controller.signal),{name:'AbortError'})
        assert.equal(requests,0)
        await assert.rejects(achievements.games(account),{message:'Xbox achievements are unavailable'})
    })
})
