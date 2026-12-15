import { app } from 'electron'
import { exposeDevTools } from './devtools.mts'
import { isolateProfile, loadMorty } from './electron.mts'
import { scenarios, seedFixtures } from './fixtures.mts'

const scenario = scenarios.find((name) => process.argv.includes(name))
const real = process.argv.includes('real')
const dir = process.env.MORTY_DEVTOOLS_DIR
const url = process.env.ELECTRON_RENDERER_URL
if (!dir || !url || (!real && !scenario)) throw new Error('Use pnpm dev:fixture or pnpm dev:mcp')
app.commandLine.appendSwitch('remote-debugging-port', '0')
const isMcpSmoke = process.env.MORTY_MCP_SMOKE === '1'
if (isMcpSmoke) {
  const mcpSmokeTimeoutMs = 30000
  setTimeout(() => {
    console.error('MCP smoke timed out')
    app.exit(1)
  }, mcpSmokeTimeoutMs)
}
const userHome = app.getPath('home')
const profile = isolateProfile()
if (real) app.setPath('home', userHome)
try {
  if (scenario) await seedFixtures(profile.home, scenario)
  app.on('window-all-closed', () => (isMcpSmoke ? app.exit(1) : app.quit()))
  app.on('browser-window-created', (_, window) => {
    const contents = window.webContents
    const rendererUrl = new URL(url).href
    contents.once('did-finish-load', () => {
      void exposeDevTools(profile.home, dir, contents.getOrCreateDevToolsTargetId(), rendererUrl)
        .then(async () => {
          if (!isMcpSmoke) return
          const { checkNavigation } = await import('./mcp-smoke.mts')
          await checkNavigation(rendererUrl)
          app.exit(0)
        })
        .catch((error: unknown) => {
          console.error(
            'Morty DevTools: failed to verify the local Electron target',
            error instanceof Error ? error.name : 'unknown'
          )
          app.exit(1)
        })
    })
  })
  await loadMorty()
} catch (error) {
  profile.cleanup()
  throw error
}
