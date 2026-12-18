import {test} from 'node:test'
import assert from 'node:assert/strict'
import {filterGames,libraryGames,ownedProducts} from '../../../desktop-v3/renderer/utils/mygames'
import {driveKey,driveLabel,namedConsoles,normalizeConsoles} from '../../../desktop-v3/renderer/utils/consoles'
import {hydrateCloudTitles} from '../../../desktop-v3/renderer/utils/cloudlibrary'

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
