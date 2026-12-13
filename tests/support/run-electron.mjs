import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const [mode, ...entries] = process.argv.slice(2)
const vitePackage = require.resolve('electron-vite/package.json')
const viteCli = join(dirname(vitePackage), require(vitePackage).bin['electron-vite'])
const fixture = mode === 'fixture'
if (!['smoke', 'fixture'].includes(mode) || !entries.length)
  throw new Error('Expected a smoke entry or fixture scenario')

for (const entry of entries) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'morty-test-')))
  const args = fixture
    ? [
        viteCli,
        'dev',
        '--entry',
        'tests/support/dev-fixture.mts',
        '--remoteDebuggingPort',
        '9222',
        '--',
        entry
      ]
    : [entry]
  const child = spawn(fixture ? process.execPath : require('electron'), args, {
    stdio: 'inherit',
    env: { ...process.env, MORTY_TEST_HOME: home }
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
    rmSync(home, { recursive: true, force: true, maxRetries: 3 })
  }
}
