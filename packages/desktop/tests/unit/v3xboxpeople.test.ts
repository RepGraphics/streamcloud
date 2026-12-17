import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gamerscoreBoard, xboxPerson} from '../../../desktop-v3/renderer/utils/xboxpeople'

test('Xbox player cards use shared profile data and discard invalid scores, images and colours', () => {
    const [player] = xboxPerson({xuid:'42',gamertag:'  Cloud  ',gamerScore:'0',preferredColor:{primaryColor:'118822'},
        detail:{bio:'  Hello! ',followerCount:0,followingCount:14}})
    assert.equal(player.color,'#118822')
    assert.equal(player.bio,'Hello!')
    assert.equal(player.followers,0)
    assert.equal(player.gamerscore,0)
    const [other] = xboxPerson({xuid:'34',gamertag:'Sky',gamerScore:'-2',displayPicRaw:'https://invalid.example/pic',
        preferredColor:{primaryColor:'url(bad)'},detail:{followerCount:-5}})
    assert.equal(other.image,undefined)
    assert.equal(other.color,undefined)
    assert.equal(other.followers,undefined)
    assert.equal(other.gamerscore,undefined)
    assert.deepEqual(xboxPerson({xuid:'35',gamertag:'Blocked',detail:{blocked:true}}),[])
})

test('lifetime scores share ranks, exclude missing scores and include the active account once', () => {
    const friends = [
        ...xboxPerson({xuid:'1',gamertag:'Duplicate',gamerScore:1}),
        ...xboxPerson({xuid:'2',gamertag:'Ace',gamerScore:'400'}),
        ...xboxPerson({xuid:'3',gamertag:'No score'}),
        ...xboxPerson({xuid:'4',gamertag:'Zero',gamerScore:'0'}),
    ]
    const board = gamerscoreBoard(friends, {xuid:'1',name:'Player',gamerscore:400})
    assert.deepEqual(board.map(entry => [entry.player.name,entry.score,entry.rank,entry.self]), [
        ['Ace',400,1,false], ['Player',400,1,true], ['Zero',0,3,false],
    ])
    assert.deepEqual(gamerscoreBoard([]),[])
})
