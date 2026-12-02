import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'

function createWindow(): void {
  const devRendererEntry = app.isPackaged ? undefined : process.env['ELECTRON_RENDERER_URL']
  const devRendererUrl = devRendererEntry ? new URL(devRendererEntry).href : undefined
  const window = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 1024,
    minHeight: 640,
    title: 'Morty',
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

  window.once('ready-to-show', () => window.show())
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => {
    // Vite reloads its entry page after re-optimizing dependencies.
    if (event.url !== devRendererUrl) event.preventDefault()
  })

  if (devRendererUrl) {
    void window.loadURL(devRendererUrl)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  app.setAppUserModelId('app.morty.desktop')
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
