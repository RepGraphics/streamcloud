import {test} from 'node:test'
import assert from 'node:assert/strict'
import {emptyLibraryCollections,toggleFavorite,openLibraryTitle,normalizeLibraryCollections} from '../../../desktop-v3/shared/librarycollections'
import {cloudHistoryIds,homeHighlights,libraryView,recentlyAddedIds} from '../../../desktop-v3/renderer/utils/librarycollections'
import {filterCloudTitles,type CloudTitle} from '../../../desktop-v3/renderer/utils/cloudlibrary'

const title=(id:string,entitled=true):CloudTitle=>({id,productId:'product-'+id,name:id,publisher:'Publisher',entitled})
test('Xbox cloud history and local opens stay distinct and never grant play access',()=>{
    const cloud=cloudHistoryIds({data:{results:[null,{titleId:''},{titleId:'Locked',details:{hasEntitlement:true}},
        {titleId:'Missing'},{titleId:'B'},{titleId:'B'},{titleId:'A'}]}})
    const state={favorites:[],recent:['A','Locked','C']}
    const titles=[title('A'),title('Locked',false),title('B'),title('C')]
    const {quick,played}=homeHighlights(titles,state,{cloud})
    assert.deepEqual(quick.map(row=>row.id),['B','A','C'])
    assert.deepEqual([...played],['B','A'])
    assert.deepEqual(libraryView(titles,state,'cloud',{cloud}).map(row=>row.id),['Locked','B','A'])
    assert.deepEqual(state.recent,['A','Locked','C'])
    assert.deepEqual(homeHighlights(titles,state,{}).quick.map(row=>row.id),['A','C'])
    assert.throws(()=>cloudHistoryIds({data:{}}))
})
test('Game Pass highlights use Store IDs, preserve catalogue order and respect current filters',()=>{
    const added=recentlyAddedIds({data:[{siglId:'additions'},{id:'invalid'},{id:'bbbb11112222'},{id:'BBBB11112222'},
        {id:'CCCC11112222'},{id:'AAAA11112222'}]})
    const games=['A','B','C','D'].map(id=>({...title(id,id!=='C'),productId:id.repeat(4)+'11112222'}))
    const state=emptyLibraryCollections()
    assert.deepEqual(added,['BBBB11112222','CCCC11112222','AAAA11112222'])
    assert.deepEqual(homeHighlights(games,state,{added}).featured.map(row=>row.id),['B','A'])
    assert.deepEqual(libraryView(filterCloudTitles(games,'A',true,'az'),state,'added',{added}).map(row=>row.id),['A'])
    assert.throws(()=>recentlyAddedIds({data:[]}))
})
test('favorites toggle immutably and reject invalid identifiers',()=>{
    const original=emptyLibraryCollections()
    const added=toggleFavorite(original,'Game A')
    assert.deepEqual(original.favorites,[])
    assert.deepEqual(added.favorites,['Game A'])
    assert.deepEqual(toggleFavorite(added,'Game A').favorites,[])
    assert.equal(toggleFavorite(original,''),original)
    assert.equal(toggleFavorite(original,' '.repeat(2)),original)
    assert.equal(toggleFavorite(original,'x'.repeat(161)),original)
})
test('favorites are bounded to 200 and older entries are evicted',()=>{
    let state=emptyLibraryCollections()
    for(let i=0;i<201;i++)state=toggleFavorite(state,'game-'+i)
    assert.equal(state.favorites.length,200)
    assert.equal(state.favorites[0],'game-1')
    assert.equal(state.favorites.at(-1),'game-200')
})
test('recent titles deduplicate and move to the front, capped at 30',()=>{
    let state=emptyLibraryCollections()
    for(let i=0;i<31;i++)state=openLibraryTitle(state,'game-'+i)
    assert.equal(state.recent.length,30)
    assert.equal(state.recent.includes('game-0'),false)
    state=openLibraryTitle(state,'game-5')
    assert.equal(state.recent[0],'game-5')
    assert.equal(state.recent.filter(id=>id==='game-5').length,1)
    assert.equal(openLibraryTitle(state,''),state)
})
test('collection views intersect with the current filtered catalog and retain recent order',()=>{
    const games=[title('Alpha'),title('Beta',false),title('Gamma')]
    let state=emptyLibraryCollections()
    for(const id of ['Alpha','Beta','missing','Gamma']){
        state=toggleFavorite(state,id)
        state=openLibraryTitle(state,id)
    }
    const available=filterCloudTitles(games,'',true,'az')
    assert.deepEqual(libraryView(available,state,'favorites').map(item=>item.id),['Alpha','Gamma'])
    assert.deepEqual(libraryView(available,state,'recent').map(item=>item.id),['Gamma','Alpha'])
    assert.deepEqual(libraryView(filterCloudTitles(games,'Alpha',true,'az'),state,'recent').map(item=>item.id),['Alpha'])
    assert.equal(libraryView(available,state,'all'),available)
})
test('new sign-in and clear operations can start with independent empty collections',()=>{
    const old=openLibraryTitle(toggleFavorite(emptyLibraryCollections(),'game'),'game')
    const next=emptyLibraryCollections()
    assert.deepEqual(next,{favorites:[],recent:[]})
    assert.notEqual(next.favorites,old.favorites)
    assert.deepEqual(libraryView([title('game')],next,'recent'),[])
})

test('persisted collections retain bounded identifiers and discard unexpected data',()=>{
    const titles=Array.from({length:220},(_,index)=>`game-${index}`)
    assert.deepEqual(normalizeLibraryCollections({favorites:titles,recent:titles,extra:'ignore'}),{
        favorites:titles.slice(-200),recent:titles.slice(0,30),
    })
    assert.deepEqual(normalizeLibraryCollections({favorites:[' ',42,'game','game','x'.repeat(161)],recent:'game'}),{
        favorites:['game'],recent:[],
    })
    assert.deepEqual(normalizeLibraryCollections(undefined),emptyLibraryCollections())
})
