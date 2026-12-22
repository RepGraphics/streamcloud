(() => {
    const region = 'https://uks.core.gssv-play-prodxhome.xboxlive.com'
    const session = '/v5/sessions/home/fixture-session'
    const attempts = []
    const manualPower = []
    const gameCommands = []
    let awake = true
    let secondAwake = true
    let active
    let remote
    let statusRetries = 0
    let handshake = false
    let failure = ''
    let buttonPressed = false
    let buttonReleased = false
    let stickMoved = false
    let stickReleased = false
    let stickClicksPressed = 0
    let stickClicksReleased = 0
    const stickClickMask = 0xc000
    let online = true
    let offlineSessionRequests = 0
    let disconnectAcknowledgements = 0
    let idleWarningAcknowledgements = 0
    let noticeSequence = 0
    Object.defineProperty(navigator, 'onLine', {configurable: true, get: () => online})
    const setOnline = value => {
        online = value
        window.dispatchEvent(new Event(value ? 'online' : 'offline'))
    }
    const handshakeDeadlines = new Set()
    const schedule = window.setTimeout.bind(window)
    // Compress the old combined watchdog before ICE finishes. The peer
    // connection and keepalive timers have their normal deadlines.
    window.setTimeout = (callback, delay, ...args) => {
        if (attempts.length === 2 && active && (delay === 45000 || delay === 90000)) {
            const step = active.at(-1)
            handshakeDeadlines.add(step + ':' + delay)
            if (step !== 'ice-answer' && delay === 45000) return schedule(callback, 2400, ...args)
        }
        return schedule(callback, delay, ...args)
    }
    const delayAnswer = () => new Promise(resolve => schedule(resolve, 1500))
    const NativePeer = window.RTCPeerConnection
    let clientPeer
    // Keep the actual WebView peer and codecs but avoid public STUN in the emulator.
    window.RTCPeerConnection = class extends NativePeer {
        constructor(config) {
            super({...config, iceServers: []})
            clientPeer = this
        }
        get connectionState() {
            return this.interrupted ? 'disconnected' : super.connectionState
        }
    }

    const reply = (status, data) => ({status, body: data === undefined ? '' : JSON.stringify(data)})
    const check = (condition, description) => {
        if (!condition) throw Error(description)
    }
    const startPeer = async sdp => {
        const peer = new NativePeer()
        const candidates = []
        let messageChannel
        let sessionNotice
        peer.onicecandidate = ({candidate}) => { if (candidate) candidates.push(candidate.toJSON()) }
        peer.ondatachannel = ({channel}) => {
            channel.binaryType = 'arraybuffer'
            if (channel.label === 'input') {
                channel.onmessage = ({data}) => {
                    const packet = new DataView(data)
                    const flags = packet.getUint16(0, true)
                    if (!(flags & 2)) return
                    // A gamepad report follows the fixed header and any video metadata reports.
                    const first = 14 + ((flags & 1) ? 1 + 28 * packet.getUint8(14) : 0)
                    const count = packet.getUint8(first)
                    for (let frame = first + 1; frame < first + 1 + count * 23; frame += 23) {
                        const buttons = packet.getUint16(frame + 1, true)
                        const a = (buttons & 16) !== 0
                        const leftX = packet.getInt16(frame + 3, true)
                        buttonPressed ||= a
                        buttonReleased ||= buttonPressed && !a
                        stickMoved ||= leftX > 5000
                        stickReleased ||= stickMoved && leftX === 0
                        stickClicksPressed |= buttons & stickClickMask
                        stickClicksReleased |= stickClicksPressed & ~buttons
                    }
                }
                return
            }
            if (channel.label !== 'message') return
            messageChannel = channel
            channel.onmessage = ({data}) => {
                const message = JSON.parse(typeof data === 'string' ? data : new TextDecoder().decode(data))
                if (message.type === 'Handshake') {
                    channel.send(JSON.stringify({type: 'HandshakeAck'}))
                    handshake = true
                } else if (sessionNotice && message.type === 'TransactionComplete' && message.id === sessionNotice.id && message.content === '""') {
                    if (sessionNotice.reason === 'WarningForBeingIdle') idleWarningAcknowledgements++
                    else disconnectAcknowledgements++
                    sessionNotice = undefined
                }
            }
        }
        const canvas = document.createElement('canvas')
        canvas.width = 320
        canvas.height = 180
        const context = canvas.getContext('2d')
        let frame = 0
        const paint = () => {
            context.fillStyle = frame++ % 2 ? '#167a61' : '#284a68'
            context.fillRect(0, 0, canvas.width, canvas.height)
        }
        paint()
        const stream = canvas.captureStream(10)
        const video = stream.getVideoTracks()[0]
        const timer = setInterval(paint, 100)
        remote = {
            peer, candidates,
            get canNotifyClientDisconnected() {
                return peer.connectionState === 'connected' && messageChannel?.readyState === 'open'
            },
            notifySessionNotice(reason) {
                check(this.canNotifyClientDisconnected, 'Xbox must send the disconnect notice over an active peer')
                const id = 'session-notice-' + ++noticeSequence
                sessionNotice = {id, reason}
                messageChannel.send(JSON.stringify({
                    type: 'TransactionStart', id,
                    target: '/streaming/sessionLifetimeManagement/serverInitiatedDisconnect',
                    content: JSON.stringify({reason}),
                }))
            },
            close() {
                clearInterval(timer)
                video.stop()
                peer.close()
            },
        }
        await peer.setRemoteDescription({type: 'offer', sdp})
        const transceiver = peer.getTransceivers().find(({receiver}) => receiver.track.kind === 'video')
        await transceiver.sender.replaceTrack(video)
        transceiver.direction = 'sendonly'
        await peer.setLocalDescription(await peer.createAnswer())
    }

    const route = async ({url, method, body, headers}) => {
        const target = new URL(url)
        const path = target.pathname
        const json = () => JSON.parse(body)
        const form = () => new URLSearchParams(body)
        switch (target.hostname + path) {
            case 'profile.xboxlive.com/users/me/profile/settings':
                return reply(200, {profileUsers:[{id:'1234', settings:[
                    {id:'Gamertag', value:'Fixture Player'},
                    {id:'Gamerscore', value:'25112'},
                ]}]})
            case 'peoplehub.xboxlive.com/users/me/people/social/decoration/preferredcolor,detail,multiplayersummary,presencedetail':
                return reply(200, {people:[
                    {xuid:'1001', gamertag:'Online Fixture', presenceState:'Online', isFavorite:true,
                        gamerScore:'30500',detail:{bio:'Fixture racer',followerCount:17,followingCount:13}},
                    {xuid:'1002', gamertag:'Offline Fixture', presenceState:'Offline'},
                ]})
            case 'peoplehub.xboxlive.com/users/me/people/recentplayers':
                if (target.search !== '?maxItems=50' || method !== 'GET') return reply(400,{})
                return reply(200, {people:[
                    {xuid:'9001',gamertag:'Recent Racer',gamerScore:'18000'},
                    {xuid:'1001',gamertag:'Online Fixture'},
                    {xuid:'9001',gamertag:'Recent Racer'},
                ]})
            case 'userpresence.xboxlive.com/users/xuid(9001)':
                return reply(200, {state:'Offline'})
            case 'userpresence.xboxlive.com/users/me':
            case 'userpresence.xboxlive.com/users/xuid(1001)':
                return reply(200, {state:'Online',devices:[{type:'XboxOne',titles:[{
                    id:'500',name:'Fixture Game',state:'Active',placement:'Full',lastModified:'2026-01-02T03:04:05.000Z',
                    activity:{richPresence:'Playing the fixture'},
                }]}]})
            case 'userstats.xboxlive.com/batch':
                check(method==='POST' && json().xuids.join(',')==='1234'
                    && json().stats.every(row=>row.name==='MinutesPlayed'), 'playtime batch')
                return reply(200,{statlistscollection:[{arrangebyfieldid:'1234',stats:[
                    {xuid:'1234',titleid:'500',name:'MinutesPlayed',value:'125'},
                ]}]})
            case 'titlehub.xboxlive.com/users/xuid(1234)/titles/titlehistory/decoration/image,achievement':
                return reply(200, {titles:[
                    {type:'Game',titleId:'200',name:'Zero-point Fixture',titleHistory:{visible:true,lastTimePlayed:'2026-01-03T00:00:00Z'}},
                    {type:'Game',titleId:'500',name:'Fixture Game',titleHistory:{visible:true,lastTimePlayed:'2026-02-03T00:00:00Z'},
                        achievement:{currentAchievements:2,totalAchievements:10,currentGamerscore:75,totalGamerscore:500}},
                    {type:'Game',titleId:'500',name:'Older duplicate',titleHistory:{visible:true,lastTimePlayed:'2026-01-01T00:00:00Z'}},
                    {type:'Game',titleId:'600',name:'Hidden',titleHistory:{visible:false,lastTimePlayed:'2026-03-03T00:00:00Z'}},
                ]})
            case 'achievements.xboxlive.com/users/xuid(1234)/history/titles':
                if (target.searchParams.get('continuationToken') === 'game-history-page-2') {
                    return reply(200, {titles:[
                        {titleId:'400', name:'Aaron Fixture', earnedAchievements:1, currentGamerscore:10, maxGamerscore:100},
                    ]})
                }
                return reply(200, {titles:[
                    {titleId:'100', name:'Quiet Fixture', earnedAchievements:0, currentGamerscore:0, maxGamerscore:100},
                    {titleId:'200', name:'Zero-point Fixture', earnedAchievements:1, currentGamerscore:0, maxGamerscore:100, lastUnlock:'2026-02-01T00:00:00.000Z'},
                    {titleId:'300', name:'Unknown Fixture', currentGamerscore:0, maxGamerscore:100},
                ],pagingInfo:{continuationToken:'game-history-page-2'}})
            case 'achievements.xboxlive.com/users/xuid(1234)/achievements':
                if (target.searchParams.get('continuationToken') === 'game-achievements-page-2') {
                    return reply(200, {achievements:[
                        {id:'c', name:'Pathfinder', lockedDescription:'Reach the summit', progressState:'NotStarted'},
                    ]})
                }
                return reply(200, {achievements:[
                    {id:'a', name:'Explorer', lockedDescription:'Find the silver key', progressState:'InProgress',
                        progression:{requirements:[{current:'2',target:'5'}]}},
                    {id:'b', name:'Champion', description:'Win a match', progressState:'Achieved'},
                ],pagingInfo:{continuationToken:'game-achievements-page-2'}})
            case 'login.microsoftonline.com/consumers/oauth2/v2.0/devicecode':
                return reply(200, {
                    user_code: 'SAMPLE', device_code: 'fixture-code', interval: 1, expires_in: 30,
                    verification_uri: 'https://microsoft.com/devicelogin',
                })
            case 'login.microsoftonline.com/consumers/oauth2/v2.0/token':
                if (form().get('grant_type') === 'refresh_token') {
                    check(form().get('refresh_token') === 'fixture-refresh', 'saved refresh token exchange')
                } else check(form().get('device_code') === 'fixture-code', 'device code exchange')
                return reply(200, {
                    access_token: 'fixture-access', refresh_token: 'fixture-refresh', id_token: 'fixture-id',
                    scope: 'xboxlive.signin', token_type: 'Bearer', expires_in: 3600, ext_expires_in: 3600,
                })
            case 'user.auth.xboxlive.com/user/authenticate':
                return reply(200, {Token: 'fixture-user'})
            case 'xsts.auth.xboxlive.com/xsts/authorize':
                if (json().RelyingParty === 'http://licensing.xboxlive.com') {
                    return reply(200,{Token:'fixture-licensing',DisplayClaims:{xui:[{uhs:'77'}]}})
                }
                return reply(200, {Token: 'fixture-xsts', DisplayClaims: {xui: [{uhs: '42', gtg: 'Fixture Player'}]}})
            case 'collections.mp.microsoft.com/v8.0/collections/b2bLicensePreview':
                check(method==='POST' && headers.authorization==='XBL3.0 x=77;fixture-licensing', 'licensing audience')
                return reply(200,{items:[
                    {productId:'ABCD12345678',productKind:'Game',status:'Active',acquisitionType:'Single',sharingSource:'None'},
                    {productId:'GAME12345678',productKind:'Game',status:'Active',acquisitionType:'Recurring',sharingSource:'None'},
                ]})
            case 'xhome.gssv-play-prod.xboxlive.com/v2/login/user':
                return reply(200, {gsToken: 'fixture-stream', market: 'GB',
                    offeringSettings: {regions: [{baseUri: region, isDefault: true}]}})
            case 'xgpuweb.gssv-play-prod.xboxlive.com/v2/login/user':
                return reply(200, {gsToken: 'fixture-cloud', market: 'GB', offeringSettings: {regions: []}})
            case 'xgpuwebf2p.gssv-play-prod.xboxlive.com/v2/login/user':
                return reply(403)
            case 'weu.core.gssv-play-prod.xboxlive.com/v2/titles/mru':
                check(headers.authorization === 'Bearer fixture-cloud' && target.searchParams.get('mr')==='25', 'cloud history')
                return reply(200,{results:[{titleId:'unknown-game'},{titleId:'other-game'},{titleId:'other-game'}]})
            case 'weu.core.gssv-play-prod.xboxlive.com/v2/titles':
                check(headers.authorization === 'Bearer fixture-cloud', 'cloud catalog authorization')
                return reply(200, {results: [
                    {titleId: 'fixture-game', details: {title: 'Fixture Game', hasEntitlement: true, productId:'ABCD12345678', userPrograms:[]}},
                    {titleId: 'other-game', details: {title: 'Other Game', hasEntitlement: true}},
                ]})
            case 'catalog.gamepass.com/sigls/v2':
                if(target.searchParams.get('id')==='f13cf6b4-57e6-4459-89df-6aec18cf0538'){
                    check(!headers.authorization,'public Game Pass list')
                    return reply(200,[{siglId:target.searchParams.get('id')},{id:'ABCD12345678'},{id:'GAME12345678'}])
                }
                return reply(200,[{siglId:target.searchParams.get('id')},{id:'GAME12345678'}])
            case 'catalog.gamepass.com/v3/products':
                return reply(200,{Products:{
                    ABCD12345678:{ProductTitle:'Fixture Game',XboxTitleId:'500'},
                    GAME12345678:{ProductTitle:'Game Pass Fixture'},
                }})
            case 'xccs.xboxlive.com/lists/devices':
                if (attempts[0]?.at(-1) === 'wake') attempts[0].push('power-on')
                return reply(200, {result: [
                    {id: 'fixture-standby', name: 'Fixture Standby Xbox', powerState: awake ? 'On' : 'ConnectedStandby',
                        remoteManagementEnabled: true, consoleStreamingEnabled: true},
                    {id: 'fixture-awake', name: 'Fixture Awake Xbox', powerState: secondAwake ? 'On' : 'ConnectedStandby',
                        storageDevices: [
                            {storageDeviceId: 'internal', storageDeviceName: 'Internal', isDefault: true, totalSpaceBytes: 500e9, freeSpaceBytes: 125e9},
                            {storageDeviceId: '12345678-1234-1234-1234-123456789012', storageDeviceName: 'Expansion', totalSpaceBytes: 1e12, freeSpaceBytes: 400e9},
                        ],
                        remoteManagementEnabled: true, consoleStreamingEnabled: true},
                ]})
            case 'xccs.xboxlive.com/lists/installedApps':
                if (target.search === '?deviceId=fixture-standby') return reply(200,{result:[
                    {name:'Fixture Game',contentType:'Game',oneStoreProductId:'ABCD12345678',instanceId:'standby!game'},
                    ...(gameCommands.includes('InstallPackages') ? [{name:'Game Pass Fixture',contentType:'Game',oneStoreProductId:'GAME12345678',instanceId:'installed'}] : []),
                ]})
                check(method === 'GET' && target.search === '?deviceId=fixture-awake', 'installed titles for selected Xbox')
                return reply(200, {result: [
                    {name: 'Fixture Game', titleId: 500, storageDeviceId: '12345678-1234-1234-1234-123456789012', contentType: 'Game', sizeInBytes: 80e9,
                        uniqueId: 'ABCDEF01-2345-6789-ABCD-EF0123456789', oneStoreProductId: 'ABCD12345678'},
                    {name: 'Other Game', titleId: 501, storageDeviceId: 'internal', contentType: 'Game', sizeInBytes: 12e9},
                    {name: 'Movies', storageDeviceId: 'internal', contentType: 'App', sizeInBytes: 90e6},
                    {name: 'Extra pack', storageDeviceId: 'internal', contentType: 'Dlc', sizeInBytes: 45e6},
                ]})
            case 'xccs.xboxlive.com/commands': {
                const command = json()
                if (command.type === 'Shell' && command.command === 'InstallPackages') {
                    check(command.linkedXboxId === 'fixture-standby' && command.parameters[0].bigCatIdList === 'GAME12345678','install on selected console')
                    gameCommands.push(command.command)
                    return reply(202)
                }
                if (command.type === 'Shell') {
                    check(method === 'POST' && command.linkedXboxId === 'fixture-awake' && command.command === 'UninstallPackage'
                        && command.parameters.length === 1 && command.parameters[0].instanceId === '{12345678-1234-1234-1234-123456789012}#ABCDEF01-2345-6789-ABCD-EF0123456789', 'uninstall selected game only')
                    gameCommands.push(command.command)
                    return reply(202)
                }
                if (command.linkedXboxId === 'fixture-awake') {
                    check(method === 'POST' && !active && attempts.length === 3
                        && command.command === (secondAwake ? 'TurnOff' : 'WakeUp'), 'manual power must match the console state')
                    manualPower.push(command.command)
                    secondAwake = !secondAwake
                    return reply(202)
                }
                check(method === 'POST' && command.command === 'WakeUp' && command.linkedXboxId === 'fixture-standby'
                    && !awake && !active, 'wake must target only the standby console before provisioning')
                awake = true
                attempts.push(['wake'])
                return reply(202)
            }
            case 'login.live.com/oauth20_token.srf':
                check(active?.at(-1) === 'ready' && method === 'POST'
                    && form().get('refresh_token') === 'fixture-refresh', 'transfer token exchange')
                active.push('transfer')
                return reply(200, {access_token: 'fixture-transfer'})
        }
        if (target.origin !== region) return reply(404)
        if (!online) {
            offlineSessionRequests++
            return reply(503)
        }
        check(headers.authorization === 'Bearer fixture-stream', 'stream authorization')
        switch (method + ' ' + path) {
            case 'POST /v5/sessions/home/play': {
                const resumed = attempts[0]?.at(-1) === 'stop'
                const expected = resumed ? 'fixture-awake' : 'fixture-standby'
                check(!active && (resumed || attempts[0]?.at(-1) === 'power-on') && json().serverId === expected,
                    'play must target the selected, powered-on console')
                active = resumed ? [] : attempts[0]
                if (resumed) attempts.push(active)
                active.push('play')
                return reply(202, {sessionPath: session})
            }
            case 'GET ' + session + '/state':
                if (active?.at(-1) === 'play' && statusRetries === 0) {
                    statusRetries++
                    return reply(503)
                }
                if (active?.at(-1) === 'play') active.push('ready')
                if (active?.at(-1) === 'ready') return reply(200, {state: 'ReadyToConnect'})
                check(active?.at(-1) === 'connect', 'provisioning requires console transfer')
                active.push('provisioned')
                return reply(200, {state: 'Provisioned'})
            case 'POST ' + session + '/connect':
                check(active?.at(-1) === 'transfer' && json().userToken === 'fixture-transfer', 'console transfer authorization')
                active.push('connect')
                return reply(204)
            case 'POST ' + session + '/sdp': {
                const offer = json()
                check(active?.at(-1) === 'provisioned' && offer.messageType === 'offer'
                    && offer.sdp.includes('m=video ') && offer.sdp.includes('m=application '), 'WebView SDP offer')
                active.push('sdp')
                if (attempts.length === 1) return reply(503)
                await startPeer(offer.sdp)
                return reply(202)
            }
            case 'GET ' + session + '/sdp':
                check(remote && ['sdp', 'sdp-unavailable'].includes(active?.at(-1)), 'SDP answer requires an offer')
                if (active.at(-1) === 'sdp') {
                    active.push('sdp-unavailable')
                    return reply(503)
                }
                await delayAnswer()
                active.push('answer')
                return reply(200, {exchangeResponse: JSON.stringify({
                    type: 'answer',
                    sdp: remote.peer.localDescription.sdp.replace(/a=(?:candidate:[^\r\n]+|end-of-candidates)\r\n/g, ''),
                })})
            case 'POST ' + session + '/ice': {
                const candidates = json().candidate
                check(remote && active?.at(-1) === 'answer' && candidates.some(item => item.candidate), 'client ICE candidates')
                for (const candidate of candidates) await remote.peer.addIceCandidate(candidate)
                active.push('ice')
                return reply(202)
            }
            case 'GET ' + session + '/ice':
                check(remote && ['ice', 'ice-unavailable'].includes(active?.at(-1)), 'remote ICE candidates')
                if (active.at(-1) === 'ice') {
                    active.push('ice-unavailable')
                    return reply(502)
                }
                if (remote.peer.iceGatheringState !== 'complete') return reply(202)
                await delayAnswer()
                active.push('ice-answer')
                return reply(200, {exchangeResponse: JSON.stringify(remote.candidates)})
            case 'POST ' + session + '/keepalive':
                return reply(204)
            case 'DELETE ' + session:
                check(active?.at(-1) === (remote ? 'ice-answer' : 'sdp'), 'cleanup must end the active session')
                remote?.close()
                remote = undefined
                active.push('stop')
                active = undefined
                return reply(204)
            default:
                throw Error('unexpected stream request')
        }
    }

    const bridge = {
        onmessage: null,
        async postMessage(message) {
            const request = JSON.parse(message)
            if (request.cancel) return
            let result
            try {
                result = await route(request)
            } catch (error) {
                failure ||= error.message
                result = reply(500)
            }
            bridge.onmessage?.({data: JSON.stringify({id: request.id, ...result})})
        },
    }
    Object.defineProperty(window, 'streamcloudXbox', {value: bridge, configurable: true})
    window.remotePlayFixture = {
        sleepDuringSetup() { awake = false },
        attempts,
        manualPower,
        gameCommands,
        setOnline,
        interruptClientPeer(interrupted) {
            if (!clientPeer) throw Error('The test player has no peer connection')
            clientPeer.interrupted = interrupted
            clientPeer.dispatchEvent(new Event('connectionstatechange'))
        },
        notifyClientDisconnected() { remote.notifySessionNotice('KickForNoClientConnection') },
        notifyIdleWarning() { remote.notifySessionNotice('WarningForBeingIdle') },
        get canNotifyClientDisconnected() { return remote?.canNotifyClientDisconnected ?? false },
        get disconnectAcknowledgements() { return disconnectAcknowledgements },
        get idleWarningAcknowledgements() { return idleWarningAcknowledgements },
        get offlineSessionRequests() { return offlineSessionRequests },
        get handshakeDeadlines() { return [...handshakeDeadlines] },
        get statusRetries() { return statusRetries },
        get failure() { return failure },
        get handshake() { return handshake },
        get touchInputPassed() { return buttonPressed && buttonReleased && stickMoved && stickReleased },
        get touchFrames() { return {buttonPressed, buttonReleased, stickMoved, stickReleased} },
        get stickClicksPassed() { return stickClicksPressed === stickClickMask && stickClicksReleased === stickClickMask },
    }
    return window.streamcloudXbox === bridge
})()
