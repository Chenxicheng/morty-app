import { app, BrowserWindow, ipcMain } from 'electron'
import { join } from 'node:path'
import appIcon from '../../build/air-pro-a-monochrome.png?asset'
import windowsIcon from '../../build/air-pro-a-monochrome.ico?asset'

import { pathToFileURL } from 'node:url'
import {
  createUsageStore,
  InvalidUsage,
  InvalidUsagePath,
  MissingSessions
} from '../features/token-overview/main/usage-store'
import { usageChannel, type UsageResult } from '../features/token-overview/shared/usage'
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
  const refresh = createUsageStore(join(app.getPath('home'), '.config', 'aipro', 'sessions'))
  let lastDiagnostic = ''
  ipcMain.handle(
    usageChannel,
    async (event, revision: unknown, ...extra: unknown[]): Promise<UsageResult> => {
      if (
        !event.senderFrame ||
        event.senderFrame !== event.sender.mainFrame ||
        event.senderFrame.url !== entrypoints.get(event.sender) ||
        extra.length ||
        typeof revision !== 'number' ||
        !Number.isSafeInteger(revision) ||
        revision < 0
      )
        throw new Error('Invalid usage request')
      try {
        const snapshot = await refresh()
        lastDiagnostic = ''
        return revision === snapshot.revision ? { ok: true } : { ok: true, snapshot }
      } catch (error) {
        const issue =
          error instanceof MissingSessions
            ? 'missing'
            : error instanceof InvalidUsage
              ? 'invalid'
              : 'read'
        const detail =
          error instanceof InvalidUsage || error instanceof InvalidUsagePath
            ? error.message
            : error instanceof Error && 'syscall' in error && 'code' in error
              ? String(error.syscall) + ' ' + String(error.code)
              : issue
        if (detail !== lastDiagnostic) console.warn('Token overview read:', detail)
        lastDiagnostic = detail
        return { ok: false, issue }
      }
    }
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
