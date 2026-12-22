import pkg from '../../package.json'
import WebsocketIPC from './websocket'

export default {

    // on(channel:string, listener){
    //     ipcRenderer.on(channel, listener)
    // },

    send(channel:string, action:string, data = {}){
        if(window.StreamCloud === undefined){
            // Electron API Not available. Lets mock!
            window.StreamCloud = this.websocketFallbackApi()
        }

        // console.log('DEBUG:', window.StreamCloud)
        return window.StreamCloud.send(channel, action, data)
    },

    on(channel:string, listener){
        if(window.StreamCloud === undefined){
            // Electron API Not available. Lets mock!
            window.StreamCloud = this.websocketFallbackApi()
        }

        // console.log('DEBUG', window.StreamCloud)
        return window.StreamCloud.on(channel, listener)
    }, 

    onAction(channel:string, action:string, listener){
        if(window.StreamCloud === undefined){
            // Electron API Not available. Lets mock!
            window.StreamCloud = this.websocketFallbackApi()
        }

        // console.log('DEBUG', window.StreamCloud)
        return window.StreamCloud.onAction(channel, action, listener)
    },

    removeListener(channel:string, listener){
        if(window.StreamCloud === undefined){
            // Electron API Not available. Lets mock!
            window.StreamCloud = this.websocketFallbackApi()
        }

        // console.log('DEBUG', window.StreamCloud)
        return window.StreamCloud.removeListener(channel, listener)
    },

    websocketFallbackApi(){
        const websocket = new WebsocketIPC((window.location.protocol === 'https:' ? 'wss://' : 'ws://') + window.location.host + '/ipc')

        console.log('Injecting StreamCloud WebSocket IPC')

        return {
            _websocket: websocket,

            send(channel, action, data){
                // console.log('StreamCloudAPI send()', channel, action, data)
                return this._websocket.send(channel, action, data)
            },
            on(channel, listener){
                // console.log('StreamCloudAPI on()', channel, listener)
                return this._websocket.on(channel, listener)
            },
            onAction(channel, action, listener){
                // console.log('StreamCloudAPI onAction()', channel, action, listener)
                return this._websocket.onAction(channel, action, listener)

            },
            removeListener(channel, listener){
                // console.log('StreamCloudAPI removeListener()', channel, listener)
                return this._websocket.removeListener(channel, listener)
            },

            getVersion(){
                return pkg.version+' (WebUI)'
            },

            openExternal(url:string){
                window.open(url, '_blank')
            },

            isWebUI(){
                return true
            },
        }
    },
}

