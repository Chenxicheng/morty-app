import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const [mode, ...entries] = process.argv.slice(2)
const vitePackage = require.resolve('electron-vite/package.json')
const viteCli = join(dirname(vitePackage), require(vitePackage).bin['electron-vite'])
const debug = mode === 'fixture' || mode === 'mcp'
if (
  (!debug && mode !== 'smoke') ||
  !entries.length ||
  (debug && entries.length !== 1) ||
  (mode === 'fixture' && entries[0] === 'real')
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
      MORTY_TEST_HOME: home,
      MORTY_DEVTOOLS_DIR: debug ? endpointDir : undefined
    }
  })
  const stop = child.kill.bind(child)
  process.once('SIGTERM', stop)
  process.once('SIGINT', stop)
  try {
    const [code] = await once(child, 'close')
    if (code !== 0) {
      process.exitCode = code ?? 1
      break
    }
  } finally {
    process.off('SIGTERM', stop)
    process.off('SIGINT', stop)
    if (debug) rmSync(endpointDir, { recursive: true, force: true })
    rmSync(home, { recursive: true, force: true, maxRetries: 3 })
  }
}
