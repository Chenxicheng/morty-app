import { spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, realpathSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it, expect } from 'vitest'

it('returns only counts or a failure category for private session records', () => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'morty-summary-')))
  const marker = randomUUID()
  const sessions = join(home, '.config', 'aipro', 'sessions')
  const file = join(sessions, marker + '.jsonl')
  const run = (): SpawnSyncReturns<string> =>
    spawnSync(process.execPath, ['--experimental-strip-types', 'tests/support/audit-history.mts'], {
      encoding: 'utf8',
      env: { ...process.env, HOME: home, USERPROFILE: home }
    })
  try {
    mkdirSync(sessions, { recursive: true })
    writeFileSync(
      file,
      [
        { type: 'session', sessionId: marker },
        {
          type: 'message.put',
          message: { id: marker, sessionId: marker, role: 'user', time: { created: 1 } }
        },
        {
          type: 'part.put',
          part: { id: 'text', type: 'text', sessionId: marker, messageId: marker, text: marker }
        }
      ]
        .map((e) => JSON.stringify(e))
        .join('\n')
    )
    const success = run()
    expect(success.status).toBe(0)
    expect(JSON.parse(success.stdout)).toEqual({
      sessions: 1,
      turns: 1,
      tasks: 0,
      unassigned: 0,
      missing: 0,
      mismatches: 0
    })
    expect(success.stderr).not.toContain(marker)
    writeFileSync(file, marker + '\n')
    const failure = run()
    expect(failure.status).not.toBe(0)
    expect(failure.stderr + failure.stdout).not.toContain(marker)
    expect(JSON.parse(failure.stdout)).toEqual({ error: 'invalid' })
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})
