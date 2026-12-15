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

type KeyOptions = { expectFocus?: boolean; modifiers?: Electron.KeyboardInputEvent['modifiers'] }
type WindowActions = {
  window: BrowserWindow
  read: (expression: string) => Promise<unknown>
  button: (name: string) => string
  mouseClick: (target: string) => Promise<void>
  click: (name: string) => Promise<unknown>
  key: (keyCode: string, target: string, options?: KeyOptions) => Promise<void>
  insertText: (text: string, target: string) => Promise<void>
  waitFor: (expression: string, step?: string) => Promise<void>
}

function windowActions(window: BrowserWindow): WindowActions {
  const read = (expression: string): Promise<unknown> =>
    window.webContents.executeJavaScript(expression)
  const button = (name: string): string =>
    `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(name)})`
  const click = (name: string): Promise<unknown> => read(button(name) + '.click()')
  async function focusWindow(): Promise<void> {
    if (
      window.isFocused() &&
      window.webContents.isFocused() &&
      (await read('document.hasFocus() && !document.hidden'))
    )
      return
    window.show()
    window.webContents.focus()
    await waitFor('!document.hidden && document.hasFocus()', 'window focus before input')
  }
  async function mouseClick(target: string): Promise<void> {
    await focusWindow()
    const point: { x: number; y: number } = await window.webContents
      .executeJavaScript(`(async () => {
      const el = ${target}
      el.scrollIntoView({block:'nearest',behavior:'instant'})
      await new Promise(requestAnimationFrame)
      const rect = el.getBoundingClientRect()
      const x = Math.floor(rect.left + rect.width / 2)
      const y = Math.floor(rect.top + rect.height / 2)
      if (!el.contains(document.elementFromPoint(x,y))) throw new Error('Mouse target obscured')
      return {x,y}
    })()`)
    window.webContents.sendInputEvent({ type: 'mouseMove', ...point })
    window.webContents.sendInputEvent({
      type: 'mouseDown',
      ...point,
      button: 'left',
      clickCount: 1
    })
    window.webContents.sendInputEvent({ type: 'mouseUp', ...point, button: 'left', clickCount: 1 })
  }
  async function focusTarget(target: string, step: string, expectFocus: boolean): Promise<void> {
    await focusWindow()
    if (!expectFocus) await read('(' + target + ')?.focus()')
    await waitFor(
      '!document.hidden && document.hasFocus() && document.activeElement === (' + target + ')',
      step
    )
  }
  async function insertText(text: string, target: string): Promise<void> {
    await focusTarget(target, 'focus before text input', true)
    await window.webContents.insertText(text)
  }
  async function key(
    keyCode: string,
    target: string,
    { expectFocus = false, modifiers = [] }: KeyOptions = {}
  ): Promise<void> {
    await focusTarget(target, 'focus before ' + keyCode, expectFocus)
    window.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers })
    window.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
  }
  async function waitFor(expression: string, step = 'window condition'): Promise<void> {
    const deadline = Date.now() + 8000
    do {
      if (await read(expression)) return
      await delay(50)
    } while (Date.now() < deadline)
    const focus = await read(`({
      role:document.activeElement?.getAttribute('role')??document.activeElement?.tagName,
      focused:document.hasFocus(),visible:!document.hidden
    })`)
    throw new Error('Timed out waiting for ' + step + ' ' + JSON.stringify(focus))
  }
  return { window, read, button, click, mouseClick, key, insertText, waitFor }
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
    window.webContents.setBackgroundThrottling(false)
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
