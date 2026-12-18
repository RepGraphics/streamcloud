import { xHomeToken } from '../types/webtoken'
import { TRPCError } from '@trpc/server'
import Http from '../lib/http.js'

function catalogLocale(market: string, language: string) {
    let locale: Intl.Locale | undefined
    try {
        locale = new Intl.Locale(language.replaceAll('_', '-'))
    } catch {
        // A missing or invalid browser locale should still allow catalog lookup.
    }
    const region = market.trim()
    return {
        market: /^[a-z]{2}$/i.test(region) ? region.toUpperCase() : locale?.maximize().region ?? 'US',
        language: locale?.baseName.toLowerCase() ?? 'en-us',
    }
}

export default class gamepassController {
    private _httpClient: Http

    constructor(request?: typeof fetch) {
        this._httpClient = new Http(request)
    }

    private _sigls = {
        new: 'f13cf6b4-57e6-4459-89df-6aec18cf0538',
        console: 'f6f1f99f-9b49-4ccd-b3bf-4d9767a77f5e',
    }

    async consoleGamePass(market:string, language:string, signal?:AbortSignal):Promise<string[]> {
        const query = new URLSearchParams({id:this._sigls.console,...catalogLocale(market,language)})
        const {data} = await this._httpClient.getRequest('catalog.gamepass.com','/sigls/v2?'+query,{},'GET',signal)
        if (!Array.isArray(data) || data[0]?.siglId !== this._sigls.console) throw Error('Game Pass catalogue unavailable')
        const ids = new Set<string>()
        for (const row of data.slice(1,5001)) {
            if (typeof row?.id==='string' && /^[A-Z0-9]{12}$/i.test(row.id)) ids.add(row.id.toUpperCase())
        }
        return [...ids]
    }

    async getTitles(token:xHomeToken) {
        if(token.token === '') {
            throw new TRPCError({
                code: 'UNAUTHORIZED',
                message: '(xHomeToken) No correct token provided',
            });
        }

        const titles = await this._httpClient.getRequest('weu.core.gssv-play-prod.xboxlive.com', '/v2/titles', {
            'Authorization': `Bearer ${token.token}`,
        })
        
        return titles
    }

    async getRecentTitles(token:xHomeToken) {
        if(token.token === '') {
            throw new TRPCError({
                code: 'UNAUTHORIZED',
                message: '(xHomeToken) No correct token provided',
            });
        }

        const titles = await this._httpClient.getRequest('weu.core.gssv-play-prod.xboxlive.com', '/v2/titles/mru?mr=25', {
            'Authorization': `Bearer ${token.token}`,
        })
        
        return titles
    }

    async getNewTitles(token:xHomeToken) {
        if(token.market === '' || token.token === '' || token.language === '') {
            throw new TRPCError({
                code: 'UNAUTHORIZED',
                message: '(xHomeToken) No correct token provided',
            });
        }

        const titles = await this._httpClient.getRequest('catalog.gamepass.com', '/sigls/v2?'+new URLSearchParams({id:this._sigls.new,market:token.market,language:token.language}).toString(), {
            'Authorization': `Bearer ${token.token}`,
        })
        
        return titles
    }

    async resolveTitles(token:xHomeToken, productIds:string[]) {
        if(token.token === '') {
            throw new TRPCError({
                code: 'UNAUTHORIZED',
                message: '(xHomeToken) No correct token provided',
            });
        }

        return this.consoleProducts(token.market,token.language,productIds)
    }

    async consoleProducts(market:string,language:string,productIds:string[],signal?:AbortSignal) {
        const locale = catalogLocale(market,language)
        const result = await this._httpClient.postRequest('catalog.gamepass.com', '/v3/products?'+new URLSearchParams({hydration:'RemoteHighSapphire0', ...locale}).toString(), {
            'ms-cv': '0.0',
            'calling-app-name': 'Greenlight',
            'calling-app-version': '3.0.0',
        },{
            Products: productIds,
        },'POST',signal)

        return result
    }

    async resolveTitle(token:xHomeToken, productId:string) {
        return (await this.resolveTitles(token, [productId]))
    }
}
