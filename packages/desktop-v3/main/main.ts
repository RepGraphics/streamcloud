import path from 'path'
import { existsSync } from 'node:fs'
import { app, dialog, shell, type IpcMainInvokeEvent } from 'electron'
import serve from 'electron-serve'
import { createWindow } from './helpers/create-window'
import { setupTrpcHandler } from './trpc-handler'
import { setupDesktopServices } from './desktop-services'
import { isDeviceSignInUrl } from '../shared/devicesignin'
import { rendererPolicy } from '../shared/rendererpolicy'
import { allowRendererPermission } from './permissions'

const isProd = process.env.NODE_ENV === 'production'

if (isProd) {
  serve({ directory: 'app' })
} else {
  const profile = `${app.getPath('userData')} (development)`
  const previous = path.join(app.getPath('appData'), 'greenlight-desktop-v3 (development)')
  app.setPath('userData', !app.commandLine.hasSwitch('user-data-dir') && !existsSync(profile) && existsSync(previous) ? previous : profile)
}

async function start() {
  await app.whenReady()

  const mainWindow = createWindow('main', {
    width: 1000,
    height: 600,
    title: 'StreamCloud V3',
    backgroundColor: '#111419',
    autoHideMenuBar: true,
    icon: isProd ? path.join(import.meta.dirname, 'images', 'streamcloud.png') : undefined,
    webPreferences: {
      sandbox: true,
      preload: path.join(import.meta.dirname, 'preload.js'),
    },
  })

  const port = process.argv[2]
  const isAppUrl = (value: string) => {
    try {
      const url = new URL(value)
      return isProd ? url.protocol === 'app:' && url.host === '.' && !url.username && !url.password
        : url.origin === `http://localhost:${port}`
    } catch {return false}
  }
  const session = mainWindow.webContents.session
  session.setPermissionCheckHandler((sender, permission, origin, details) =>
    sender === mainWindow.webContents && isAppUrl(origin) && allowRendererPermission(permission, details, isAppUrl))
  session.setPermissionRequestHandler((sender, permission, respond, details) => {
    respond(sender === mainWindow.webContents && allowRendererPermission(permission, details, isAppUrl))
  })
  const trusted = (event: IpcMainInvokeEvent) => event.sender === mainWindow.webContents
    && event.senderFrame !== null && event.senderFrame === mainWindow.webContents.mainFrame
    && isAppUrl(event.senderFrame.url)
  const accounts = setupDesktopServices(trusted, mainWindow)
  setupTrpcHandler(trusted, (type, token) => accounts.streamRefreshToken(type, token))
  mainWindow.webContents.on('will-navigate', (event, url) => {if (!isAppUrl(url)) event.preventDefault()})
  mainWindow.webContents.on('will-prevent-unload', event => {
    const response = dialog.showMessageBoxSync(mainWindow, {
      type: 'warning',
      title: 'StreamCloud V3',
      message: 'Leave this screen?',
      detail: 'Leaving clears any capture held here. If you’re streaming, end the session first to let Xbox close it.',
      buttons: ['Keep open', 'Leave'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    })
    if (response === 1) event.preventDefault()
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isDeviceSignInUrl(url)) void shell.openExternal(url).catch(() => {})
    return { action: 'deny' }
  })

  if (isProd) {
    session.webRequest.onHeadersReceived((details, done) => {
      if (details.resourceType !== 'mainFrame' || !isAppUrl(details.url)) return done({})
      done({responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [rendererPolicy],
        'Referrer-Policy': ['no-referrer'],
      }})
    })
    await mainWindow.loadURL('app://./app')
  } else {
    await mainWindow.loadURL(`http://localhost:${port}/app`)
    mainWindow.webContents.openDevTools()
  }
  app.on('second-instance', () => {
    if (mainWindow.isDestroyed()) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })
}

if (app.requestSingleInstanceLock()) {
  void start().catch(() => {
    console.error('Could not start the StreamCloud V3 window.')
    app.quit()
  })
} else {
  app.quit()
}

app.on('window-all-closed', () => {
  app.quit()
})
