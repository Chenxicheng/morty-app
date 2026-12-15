import { homedir } from 'node:os'
import { resolve, join } from 'node:path'
import { runnerImport } from 'vite'

const options = { configFile: false, logLevel: 'silent', envFile: false } as const
const {
  module: { createAiproProvider, InvalidUsage }
} = await runnerImport<typeof import('../../src/providers/aipro/provider')>(
  resolve('src/providers/aipro/provider.ts'),
  options
)
const {
  module: { sessionDetail }
} = await runnerImport<typeof import('../../src/features/sessions/main/detail')>(
  resolve('src/features/sessions/main/detail.ts'),
  options
)
const load = createAiproProvider(join(homedir(), '.config', 'aipro', 'sessions'))
try {
  const { sessions } = await load()
  const counters = {
    sessions: sessions.length,
    turns: 0,
    tasks: 0,
    unassigned: 0,
    missing: 0,
    mismatches: 0
  }
  for (const session of sessions) {
    const history = await load.history(session.id)
    if (!history) {
      counters.missing++
      continue
    }
    const detail = sessionDetail(history, false)
    counters.turns += detail.turns.length
    counters.tasks += detail.tasks.length
    counters.unassigned += detail.unassigned.length
    const actual = detail.turns.reduce((total, turn) => total + (turn.total ?? 0), 0)
    if (actual !== session.steps.reduce((total, s) => total + s.input + s.output, 0))
      counters.mismatches++
  }
  console.log(JSON.stringify(counters))
  if (counters.mismatches || counters.missing || counters.unassigned) process.exitCode = 1
} catch (error) {
  console.log(JSON.stringify({ error: error instanceof InvalidUsage ? 'invalid' : 'read' }))
  process.exitCode = 1
}
