import {strict as assert} from 'node:assert'
import {describe, it} from 'mocha'
import {iceCandidateLimit, xboxIceAnswer} from '../src/server/iceexchange'

describe('Remote Play ICE routing', () => {
    const route = {candidate: 'candidate:1 1 UDP 1 2001:0:4136:e378:8000:63bf:3fff:fdd2 9002 typ host'}
    const end = {candidate: ''}

    it('keeps the end marker and leaves space for it when adding console routes', () => {
        const routes = Array(iceCandidateLimit - 2).fill(route)
        const answer = xboxIceAnswer(JSON.stringify([end, ...routes]), true)
        assert.equal(answer.length, iceCandidateLimit)
        assert.deepEqual(answer.at(-1), end)
        assert.match(answer.at(-2)!.candidate, /192\.0\.2\.45 9002 typ host$/)
    })

    it('never expands a non-UDP or secondary component into a primary UDP route', () => {
        const entries = [
            {candidate: route.candidate.replace(' UDP ', ' TCP ')},
            {candidate: route.candidate.replace(' 1 UDP ', ' 2 UDP ')},
            end,
        ]
        assert.deepEqual(xboxIceAnswer(JSON.stringify(entries), true), entries)
    })

    it('rejects oversized answers and embedded line breaks before expanding routes', () => {
        for (const entries of [Array(iceCandidateLimit + 1).fill(route), [{candidate: route.candidate + '\r\na=end-of-candidates'}]]) {
            assert.throws(() => xboxIceAnswer(JSON.stringify(entries), true), /Invalid Xbox ICE response/)
        }
    })
})
