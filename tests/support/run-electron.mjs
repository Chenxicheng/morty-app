import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const [mode, ...entries] = process.argv.slice(2)
if (mode === 'fixture' && !entries.length) entries.push('normal')
const vitePackage = require.resolve('electron-vite/package.json')
const viteCli = join(dirname(vitePackage), require(vitePackage).bin['electron-vite'])
const isMcpSmoke = mode === 'mcp-smoke'
const debug = isMcpSmoke || mode === 'fixture' || mode === 'mcp'
if (
  (!debug && mode !== 'smoke') ||
  !entries.length ||
  (debug && entries.length !== 1) ||
  (mode !== 'mcp' && entries[0] === 'real')
)
  throw new Error('Expected a smoke entry or fixture scenario')

const endpointDir = resolve('node_modules/.cache/morty-devtools')
if (debug) {
  if (!existsSync('node_modules/.bin/chrome-devtools-mcp')) {
    throw new Error('Missing chrome-devtools-mcp. Run pnpm install --frozen-lockfile.')
  }
  mkdirSync(dirname(endpointDir), { recursive: true })
  if (existsSync(endpointDir))
    throw new Error('Morty DevTools already active. Close the previous session first.')
  mkdirSync(endpointDir, { mode: 0o700 })
}

for (const entry of entries) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'morty-test-')))
  const args = debug
    ? [viteCli, 'dev', '--entry', 'tests/support/dev-fixture.mts', '--', entry]
    : [entry]
  const child = spawn(debug ? process.execPath : require('electron'), args, {
    stdio: 'inherit',
    env: {
      ...process.env,
      MORTY_MCP_SMOKE: isMcpSmoke ? '1' : undefined,
      MORTY_TEST_HOME: home,
      MORTY_DEVTOOLS_DIR: debug ? endpointDir : undefined
    }
  })
  const stop = child.kill.bind(child)
  process.once('SIGTERM', stop)
  process.once('SIGINT', stop)
  let port
  try {
    const [code] = await once(child, 'close')
    if (code !== 0) {
      process.exitCode = code ?? 1
      break
    }
    if (isMcpSmoke)
      port = Number.parseInt(readFileSync(join(endpointDir, 'DevToolsActivePort'), 'utf8'), 10)
  } finally {
    process.off('SIGTERM', stop)
    process.off('SIGINT', stop)
    if (debug) rmSync(endpointDir, { recursive: true, force: true })
    rmSync(home, { recursive: true, force: true, maxRetries: 3 })
  }
  if (port !== undefined) {
    if (existsSync(endpointDir)) throw new Error('MCP endpoint still exists')
    const probe = createServer().listen(port, '127.0.0.1')
    await once(probe, 'listening')
    probe.close()
    console.log('Electron MCP smoke passed: fixture, navigation and port cleanup')
  }
}
