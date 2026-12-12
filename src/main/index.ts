import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import appIcon from '../../build/air-pro-a-monochrome.png?asset'
import windowsIcon from '../../build/air-pro-a-monochrome.ico?asset'
import { registerUsage } from '../features/usage/main/register-usage'

const entrypoints = new WeakMap<Electron.WebContents, string>()

function createWindow(): void {
  const devRendererEntry = app.isPackaged ? undefined : process.env['ELECTRON_RENDERER_URL']
  const devRendererUrl = devRendererEntry ? new URL(devRendererEntry).href : undefined
  const window = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 1024,
    minHeight: 640,
    title: 'morty',
    icon: process.platform === 'win32' ? windowsIcon : appIcon,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      height: 46,
      ...(process.platform === 'win32' ? { color: '#00000000' } : {})
    },
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  })

  entrypoints.set(
    window.webContents,
    devRendererUrl ?? pathToFileURL(join(__dirname, '../renderer/index.html')).href
  )
  window.once('ready-to-show', () => window.show())
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => {
    if (event.url !== devRendererUrl) event.preventDefault()
  })

  if (devRendererUrl) {
    void window.loadURL(devRendererUrl)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  if (!app.isPackaged) app.dock?.setIcon(appIcon)
  registerUsage(
    ({ sender, senderFrame }) =>
      senderFrame !== null &&
      senderFrame === sender.mainFrame &&
      senderFrame.url === entrypoints.get(sender)
  )
  app.setAppUserModelId('app.morty.desktop')
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
