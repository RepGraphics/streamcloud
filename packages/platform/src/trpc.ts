import AuthController from './controller/auth.js';
import ProfileController from './controller/profile.js';
import SmartglassController from './controller/smartglass.js';
import { createPlatformRouter } from './router.js';

export { router, publicProcedure, createCallerFactory } from './router.js';

const auth = new AuthController();
const smartglass = new SmartglassController();
export const appRouter = createPlatformRouter({
    auth: {
        startMsalAuth: () => auth.startMsalAuth(),
        verifyDeviceCode: deviceCode => auth.verifyDeviceCode(deviceCode),
        refreshUserToken: token => auth.refreshUserToken(token),
        getStreamingTokens: token => auth.getStreamingTokens(token),
        getWebToken: token => auth.getWebToken(token),
    },
    profile: new ProfileController(),
    smartglass: {
        getConsolesList: (token, signal) => smartglass.getConsolesList(token, signal),
        getInstalledApps: (token, id, signal) => smartglass.getInstalledApps(token, id, signal),
        manageGame: (token, id, game, signal) => smartglass.manageGame(token,id,game,signal),
        wakeConsole: (token, id, signal) => smartglass.wakeConsole(token, id, signal),
        powerOffConsole: (token, id, signal) => smartglass.powerOffConsole(token, id, signal),
    },
});

export default appRouter;
