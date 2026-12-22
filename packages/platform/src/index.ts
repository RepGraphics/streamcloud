import { appRouter as trpcAppRouter, createCallerFactory as trpcCreateCallerFactory } from './trpc.js'

export default class StreamCloudPlatform {
    appRouter:typeof trpcAppRouter = trpcAppRouter
}

export const appRouter = trpcAppRouter
export const createCallerFactory = trpcCreateCallerFactory
export {default as XboxAuthController} from './controller/auth.js'
export {default as SmartglassController} from './controller/smartglass.js'
