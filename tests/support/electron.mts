import { app, type BrowserWindow } from 'electron'
import { once } from 'node:events'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

export function isolateProfile(): { home: string; cleanup: () => void } {
  const managed = process.env['MORTY_TEST_HOME']
  const home = managed ?? realpathSync(mkdtempSync(join(tmpdir(), 'morty-test-')))
  const cleanup = (): void => {
    if (!managed) rmSync(home, { recursive: true, force: true, maxRetries: 3 })
  }
  app.setPath('home', home)
  app.setPath('userData', home)
  app.setPath('sessionData', home)
  app.once('quit', cleanup)
  return { home, cleanup }
}

export const loadMorty = (): Promise<unknown> =>
  import(new URL('../../out/main/index.js', import.meta.url).href)

type WindowActions = {
  window: BrowserWindow
  read: (expression: string) => Promise<unknown>
  button: (name: string) => string
  click: (name: string) => Promise<unknown>
  key: (keyCode: string) => void
  waitFor: (expression: string) => Promise<void>
}

function windowActions(window: BrowserWindow): WindowActions {
  const read = (expression: string): Promise<unknown> =>
    window.webContents.executeJavaScript(expression)
  const button = (name: string): string =>
    `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(name)})`
  const click = (name: string): Promise<unknown> => read(button(name) + '.click()')
  function key(keyCode: string): void {
    window.webContents.sendInputEvent({ type: 'keyDown', keyCode })
    window.webContents.sendInputEvent({ type: 'keyUp', keyCode })
  }
  async function waitFor(expression: string): Promise<void> {
    const deadline = Date.now() + 8000
    do {
      if (await read(expression)) return
      await delay(50)
    } while (Date.now() < deadline)
    throw new Error('Timed out waiting for ' + expression)
  }
  return { window, read, button, click, key, waitFor }
}

export async function runSmoke(
  profile: ReturnType<typeof isolateProfile>,
  verify: (actions: WindowActions) => Promise<void>,
  setup?: (window: BrowserWindow) => void
): Promise<void> {
  const timeout = setTimeout(() => {
    console.error('Electron smoke test timed out')
    profile.cleanup()
    app.exit(1)
  }, 20000)
  app.once('browser-window-created', (_, window) => {
    setup?.(window)
    window.webContents.once('did-finish-load', async () => {
      let status = 0
      try {
        if (!window.isVisible()) await once(window, 'show')
        window.focus()
        window.webContents.focus()
        const actions = windowActions(window)
        await actions.waitFor('document.hasFocus()')
        await verify(actions)
      } catch (error) {
        console.error(error)
        status = 1
      } finally {
        clearTimeout(timeout)
        window.destroy()
        profile.cleanup()
        app.exit(status)
      }
    })
  })
  await loadMorty()
}
