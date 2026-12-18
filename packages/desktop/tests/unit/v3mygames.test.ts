import {test} from 'node:test'
import assert from 'node:assert/strict'
import {filterGames,libraryGames,ownedProducts} from '../../../desktop-v3/renderer/utils/mygames'
import {driveKey,driveLabel} from '../../../desktop-v3/renderer/utils/consoles'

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
