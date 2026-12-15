import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isolateProfile, runSmoke } from '../support/electron.mts'

const profile = isolateProfile()
const sessions = join(profile.home, '.config', 'aipro', 'sessions')
await mkdir(sessions, { recursive: true })
const log = join(sessions, 'refresh.jsonl')
const created = Date.now()
const writeUsage = (input: number): Promise<void> =>
  writeFile(
    log,
    JSON.stringify({
      type: 'message.put',
      message: {
        id: 'answer',
        sessionId: 'refresh',
        role: 'assistant',
        modelId: 'demo',
        time: { created },
        finish: 'stop',
        tokens: { input, output: 2, reasoning: 0, cache: { read: 0, write: 0 } }
      }
    }) + '\n'
  )

await writeUsage(10)
await runSmoke(profile, async ({ window, waitFor }) => {
  const total = "document.querySelector('.usage-overview dd')?.title"
  await waitFor(total + "==='12' && !document.hidden", 'initial usage')
  await writeUsage(100)
  await waitFor(total + "==='102' && !document.hidden", 'scheduled refresh')
  window.webContents.setBackgroundThrottling(true)
  window.hide()
  await waitFor('document.hidden', 'window hidden')
  await writeUsage(200)
  const shown = performance.now()
  window.show()
  await waitFor('!document.hidden && ' + total + "==='202'", 'refresh on return')
  assert.ok(performance.now() - shown < 5000, 'Return should refresh before the next timer tick')
  console.log('Electron refresh passed: scheduled refresh and visibility recovery')
})
