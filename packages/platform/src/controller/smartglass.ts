import XboxApiClient from 'xbox-webapi'
import { WebToken } from '../types/webtoken'
import { TRPCError } from '@trpc/server'

export default class smartglassController {

    private pendingPowerOff = new Set<string>()

    private provider(token:WebToken) {
        if(token.uhs === '' || token.token === '') {
            throw new TRPCError({
                code: 'UNAUTHORIZED',
                message: '(WebApi) No token or uhs provided',
            });
        }

        const apiClient = new ((XboxApiClient as any) as { default: typeof XboxApiClient }).default({
            uhs: token.uhs,
            token: token.token
        })

        return apiClient.providers['smartglass']
    }

    getConsolesList(token:WebToken) {
        return this.provider(token).getConsolesList()
    }

    wakeConsole(token:WebToken, id:string) {
        return this.provider(token).powerOn(id)
    }

    async powerOffConsole(token:WebToken, id:string) {
        const provider = this.provider(token)
        const key = token.uhs + ':' + id
        if (this.pendingPowerOff.has(key)) throw new TRPCError({code:'CONFLICT',message:'Xbox power request already pending.'})
        this.pendingPowerOff.add(key)
        try {
            const response = await provider.getConsolesList()
            const consoles = response.data?.result
            if (!Array.isArray(consoles)) throw new Error('Xbox console list is unavailable')
            const console = consoles.find(item => item?.id === id)
            if (console?.remoteManagementEnabled !== true) return 'unavailable'
            if (typeof console.powerState === 'string' && console.powerState.trim().toLowerCase() === 'off') return 'already-off'
            await provider.powerOff(id)
            return 'sent'
        } finally {
            this.pendingPowerOff.delete(key)
        }
    }
}
