import {test} from 'node:test'
import assert from 'node:assert/strict'
import {filterGames,libraryGames,ownedProducts,playtimeLabel} from '../../../desktop-v3/renderer/utils/mygames'
import {driveKey,driveLabel,namedConsoles,normalizeConsoles} from '../../../desktop-v3/renderer/utils/consoles'
import {hydrateCloudTitles} from '../../../desktop-v3/renderer/utils/cloudlibrary'

test('recent Game Pass additions must be in the regional console list and selected collection',()=>{
    const owned=new Map([['A','Alpha'],['B','Bravo'],['C','Charlie']])
    const games=libraryGames([],owned,new Set(['A','B']),new Map())
    const added=new Set(['B','C'])
    assert.deepEqual(filterGames(games,'owned','','name','added',added).map(row=>row.name),['Bravo'])
    assert.deepEqual(filterGames(games,'installed','','name','added',added),[])
})

test('My Games matches Xbox history by title ID, respects separate editions and filters by unlocks',()=>{
    const owned=new Map([['AAAA11112222','Race'],['BBBB11112222','Race']])
    const metadata=hydrateCloudTitles([...owned.keys()].map(productId=>({id:productId,productId,name:'',publisher:'',entitled:false})),
        {data:{Products:{AAAA11112222:{XboxTitleId:'512'},BBBB11112222:{XboxTitleId:513}}}})
    const game={titleId:'512',urls:[],played:{name:'Race',at:400},progress:{currentAchievements:3,totalAchievements:5,currentGamerscore:90,totalGamerscore:100}}
    const games=libraryGames([{name:'Race',kind:'game',productId:'AAAA11112222',titleId:'511'}],
        owned,new Set(),new Map(metadata.map(row=>[row.productId,row])),[
            game,{...game,titleId:'511',played:{name:'Race',at:300}},
            {...game,titleId:'513',progress:{...game.progress,currentAchievements:5}},
            {...game,titleId:'513',played:{name:'Race',at:100}},
        ])
    assert.deepEqual(filterGames(games,'all','','played').map(row=>row.title?.titleId),['513','511'])
    assert.deepEqual(filterGames(games,'owned','','name','complete').map(row=>row.productId),['BBBB11112222'])
    assert.deepEqual(filterGames(games,'installed','','name','started').map(row=>row.productId),['AAAA11112222'])
    assert.equal(filterGames(games,'all','','name','console').length,1)
    assert.deepEqual([0,45,120,125].map(playtimeLabel),['0m','45m','2h','2h 5m'])
})

test('owned games include non-streaming titles without offering PC-only products for Xbox installation',()=>{
    const owned=new Map([['AAAA11112222',''],['BBBB11112222','']])
    const details=hydrateCloudTitles([...owned.keys()].map(productId=>({id:productId,productId,name:'',publisher:'',entitled:false})),
        {data:{Products:{AAAA11112222:{ProductTitle:'Racing',AvailablePlatforms:['PC','XboxOne']},
            BBBB11112222:{ProductTitle:'Flight',AvailablePlatforms:['PC','Handheld']}}}})
    const games=libraryGames([],owned,new Set(),new Map(details.map(game=>[game.productId,game])))
    assert.deepEqual(filterGames(games,'owned','','name').map(game=>game.name),['Flight','Racing'])
    assert.deepEqual(filterGames(games,'available','','name').map(game=>game.name),['Racing'])
})

test('console labels honor local names and distinguish duplicate Xbox names regardless of list order',()=>{
    const devices=normalizeConsoles({data:{result:[{id:'b',name:'Xbox'},{id:'a',name:'Xbox'}]}})
    assert.deepEqual(namedConsoles(devices,new Map()).map(item=>item.name),['Xbox · 2','Xbox · 1'])
    assert.deepEqual(namedConsoles([...devices].reverse(),new Map()).map(item=>item.name),['Xbox · 1','Xbox · 2'])
    assert.deepEqual(namedConsoles(devices,new Map([['a',{name:'Lounge'}]])).map(item=>item.name),['Xbox','Lounge'])
    assert.equal(namedConsoles(devices.slice(0,1),new Map())[0].name,'Xbox')
})

test('My Games distinguishes ownership from subscription access, free games and catalogue availability',()=>{
    const owned = ownedProducts({data:{results:[
        {titleId:'Owned',details:{productId:'aaaa11112222',userPrograms:['BYOG'],hasEntitlement:true}},
        {titleId:'Pass',details:{productId:'BBBB11112222',programs:['BYOG'],userPrograms:['GPULTIMATE'],hasEntitlement:true}},
        {titleId:'Free',details:{productId:'CCCC11112222',isFreeInStore:true,hasEntitlement:true}},
        {titleId:'Expired',details:{productId:'DDDD11112222',userPrograms:['BYOG'],hasEntitlement:false}},
    ]}})
    assert.deepEqual([...owned],[['AAAA11112222','Owned']])
    assert.throws(()=>ownedProducts({data:{}}))
})

test('My Games matches products without losing separate installed copies or inferring ownership from a name',()=>{
    const game={name:'Race',productId:'AAAA11112222',kind:'game' as const}
    const games=libraryGames([{...game,gameKey:'copy1',bytes:1},{...game,gameKey:'copy2',bytes:2},
        {name:'Race',kind:'game'},{name:'App',kind:'app'}],new Map([[game.productId,game.name]]),
        new Set([game.productId,'BBBB11112222']),new Map([['BBBB11112222',{productId:'BBBB11112222',name:'Adventure',publisher:'',id:'game',entitled:false}]]))
    assert.equal(games.length,4)
    assert.equal(filterGames(games,'pass','','name').length,3)
    assert.deepEqual(filterGames(games,'owned','RACE','size').map(item=>item.key),['copy2','copy1'])
    assert.deepEqual(filterGames(games,'available','','name').map(item=>item.name),['Adventure'])
    assert.equal(filterGames(games,'installed','','name').length,3)
    const device={id:'x',name:'Xbox',powerState:'On',remoteManagementEnabled:true,consoleStreamingEnabled:true,
        drives:[{id:'{ABCD}',name:'USB',primary:true,total:3,free:1}]}
    assert.equal(driveKey('abcd'),driveKey('{ABCD}'))
    assert.equal(driveLabel(device,'abcd'),'USB')
    assert.equal(driveLabel(device),'Drive not reported')
})
