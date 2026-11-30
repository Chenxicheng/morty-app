import assert from 'node:assert/strict'
import { app } from 'electron'

const timeout = setTimeout(() => {
  console.error('Electron smoke test timed out')
  app.exit(1)
}, 15000)

app.on('browser-window-created', (_, window) => {
  const errors = []
  window.webContents.on('preload-error', (_, path, error) => errors.push(`${path}: ${error}`))
  window.webContents.on('console-message', (details) => {
    if (details.level === 'error') errors.push(details.message)
  })
  window.webContents.once('did-finish-load', async () => {
    try {
      const preferences = window.webContents.getLastWebPreferences()
      assert.equal(preferences.sandbox, true)
      assert.equal(preferences.contextIsolation, true)
      assert.equal(preferences.nodeIntegration, false)
      assert.deepEqual(window.getMinimumSize(), [1024, 640])
      const page = await window.webContents.executeJavaScript(`({
        title: document.title,
        heading: document.querySelector('h1')?.textContent,
        layout: getComputedStyle(document.querySelector('main')).display,
        require: typeof window.require,
        ipc: typeof window.electron
      })`)
      assert.deepEqual(page, {
        title: 'Morty',
        heading: 'Morty',
        layout: 'flex',
        require: 'undefined',
        ipc: 'undefined'
      })
      const theme = await window.webContents.executeJavaScript(`(async () => {
        const fonts = await document.fonts.load('16px "Geist Variable"')
        const light = getComputedStyle(document.body).backgroundColor
        document.documentElement.classList.add('dark')
        const dark = getComputedStyle(document.body).backgroundColor
        document.documentElement.classList.remove('dark')
        return {
          light,
          dark,
          fontLoaded: fonts.length > 0 && fonts.every(font => font.status === 'loaded')
        }
      })()`)
      assert.deepEqual(theme, {
        light: 'rgb(255, 255, 255)',
        dark: 'rgb(18, 18, 18)',
        fontLoaded: true
      })
      assert.deepEqual(errors, [])
      console.log('Electron smoke test passed: renderer, themes, font, window limits, isolation')
      clearTimeout(timeout)
      app.exit(0)
    } catch (error) {
      console.error(error)
      app.exit(1)
    }
  })
})

await import('../out/main/index.js')
