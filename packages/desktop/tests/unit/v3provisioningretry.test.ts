import {test} from 'node:test'
import assert from 'node:assert/strict'
import {maxProvisioningStatusRetries, provisioningRetryDelay, retryableProvisioningError} from '../../../player/src/client/lib/provisioningretry'

test('provisioning retries transient errors and stops for rejected sessions',()=>{
    for (const error of [
        {data:{httpStatus:408}},
        {data:{httpStatus:429}},
        {data:{httpStatus:503}},
        {code:'INTERNAL_SERVER_ERROR'},
        {name:'TimeoutError'},
        {name:'TypeError'},
    ]) assert.equal(retryableProvisioningError(error),true)
    for (const error of [
        {data:{httpStatus:401}},
        {data:{httpStatus:404}},
        {code:'UNAUTHORIZED'},
        {code:'NOT_FOUND'},
        new Error('Invalid session'),
    ]) assert.equal(retryableProvisioningError(error),false)
})

test('provisioning retries use bounded backoff and an explicit cap',()=>{
    assert.deepEqual([1,2,3,4,10].map(provisioningRetryDelay),[1500,3000,5000,5000,5000])
    assert.equal(maxProvisioningStatusRetries,10)
})
