import { expect, it } from 'vitest'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createAiproProvider, type SourceSession } from '../../src/providers/aipro/provider'
import { seedFixtures } from '../support/fixtures.mts'
import { sessionDetail } from '../../src/features/sessions/main/detail'
import { localDay, selectUsage } from '../../src/features/usage/main/scope'
import { makeReport } from '../../src/features/token-overview/main/report'
import { sessionsReport } from '../../src/features/sessions/main/report'

const today = '2026-12-12'
const midnight = new Date(today + 'T00:00:00').getTime()
const minute = 60000

function session(id: string, input = 100, read = 20, created = midnight): SourceSession {
  return {
    id,
    created,
    estimated: false,
    addedRevision: 1,
    steps: [
      {
        created: midnight,
        completed: midnight + 10 * minute,
        model: 'A',
        input,
        read,
        write: 0,
        output: 0,
        reasoning: 0,
        finish: 'stop',
        error: false
      }
    ]
  }
}

it('matches entire sessions, retains period-wide cache restrictions and counts zero-token failures', () => {
  const multi = session('one', 10000)
  multi.steps.push({ ...session('two', 90000).steps[0], model: 'B', created: midnight + 1 })
  const failed = session('fail', 0, 0)
  failed.steps[0].finish = 'error'
  const invalid = session('odd', 1, 5)
  invalid.steps[0].model = 'other'
  const scope = selectUsage([multi, failed, invalid], today, '今天', true)
  const overview = makeReport(scope)
  const full = sessionsReport(scope, { search: '' })
  expect(full.total).toBe(overview.total)
  expect(full.sessions).toBe(3)
  expect(overview.sessions).toBe(3)
  expect(full.totals).toMatchObject({ calls: 4, failedCalls: 1 })
  const result = sessionsReport(scope, { search: 'A', expanded: 'one' })
  expect(result).toMatchObject({
    sessions: 2,
    total: 100000,
    excludingCache: false,
    readExceedsInput: true
  })
  expect(result.rows.find((row) => row.id === 'one')).toMatchObject({
    total: 100000,
    model: 'B',
    modelCount: 2,
    detail: {
      models: expect.arrayContaining([expect.objectContaining({ name: 'A', total: 10000 })])
    }
  })
})

it('uses local creation days for inclusion, clips overnight spans, then unions overlapping sessions', () => {
  const overnight = session('night')
  overnight.steps[0].created = midnight - minute
  overnight.steps[0].completed = midnight + 2 * minute
  const cases = [session('a'), session('b'), overnight]
  const query = (): ReturnType<typeof sessionsReport> =>
    sessionsReport(selectUsage(cases, today, '今天', false), { search: '', expanded: 'night' })
  expect(query()).toMatchObject({ sessions: 2, activeMs: 10 * minute, total: 200 })
  overnight.steps.push({
    ...session('x').steps[0],
    created: midnight + 11 * minute,
    completed: midnight + 12 * minute
  })
  expect(query()).toMatchObject({ sessions: 3, activeMs: 11 * minute, total: 300 })
  expect(query().rows.find((row) => row.id === 'night')?.detail?.activeMs).toBe(3 * minute)
  overnight.steps[1].completed = undefined
  expect(query().rows.find((row) => row.id === 'night')?.detail?.activeMs).toBe(2 * minute)
})

it('uses nearest rank on adjusted totals, separates projects by directory and unknown duration from zero', () => {
  const a = session('a', 10000, 2000)
  const b = session('b', 90000, 70000)
  a.directory = '/a/app'
  b.directory = '/b/app'
  a.steps[0].completed = undefined
  b.steps[0].completed = midnight
  const filtered = selectUsage([a, b], today, '今天', true)
  expect(sessionsReport(filtered, { search: '' })).toMatchObject({
    median: 8000,
    p90: 20000,
    projects: 2,
    activeMs: 0
  })
  expect(sessionsReport(filtered, { search: '/a/' })).toMatchObject({
    sessions: 1,
    activeMs: null,
    median: 8000
  })
  expect(sessionsReport(filtered, { search: 'missing' })).toMatchObject({
    sessions: 0,
    median: null,
    p90: null,
    rows: []
  })
})

it('pages equal timestamps in both directions and keeps an older page anchored after insertion', () => {
  const cases = Array.from({ length: 41 }, (_, i) => session(String(i).padStart(2, '0')))
  const scope = selectUsage(cases, today, '今天', false)
  const first = sessionsReport(scope, { search: '' })
  const second = sessionsReport(scope, {
    search: '',
    cursor: { direction: 'older', key: first.rows[19] }
  })
  const last = sessionsReport(scope, {
    search: '',
    cursor: { direction: 'older', key: second.rows[19] }
  })
  expect([first, second, last].map((p) => p.rows.length)).toEqual([20, 20, 1])
  expect(new Set([...first.rows, ...second.rows, ...last.rows].map((row) => row.id)).size).toBe(41)
  expect(
    sessionsReport(scope, { search: '', cursor: { direction: 'newer', key: second.rows[0] } }).rows
  ).toEqual(first.rows)
  const updated = selectUsage(
    [session('new', 100, 0, midnight + 1), ...cases],
    today,
    '今天',
    false
  )
  const kept = sessionsReport(updated, {
    search: '',
    cursor: { direction: 'stay', key: second.rows[0] }
  })
  expect(kept.rows).toEqual(second.rows)
  expect(kept.sessions).toBe(42)
  expect(kept.newerCount).toBe(21)
})

it('ignores a previous-day step ending exactly at midnight when today has no measurable duration', () => {
  const item = session('edge')
  item.steps[0].completed = undefined
  item.steps.push({ ...session('older').steps[0], created: midnight - 1, completed: midnight })
  expect(
    sessionsReport(selectUsage([item], today, '今天', false), { search: '' }).activeMs
  ).toBeNull()
})

it('returns only displayed counts on collapsed rows and limits per-model data to the expanded session', () => {
  const scope = selectUsage([session('one'), session('two')], today, '今天', false)
  const { rows } = sessionsReport(scope, { search: '', expanded: 'two' })
  expect(rows[0].counts).toEqual({ input: 100, output: 0, read: 20 })
  expect(rows[0].detail).toBeUndefined()
  expect(rows[0]).not.toHaveProperty('activeMs')
  expect(rows[1].detail?.activeMs).toBe(10 * minute)
})

it('reconciles file-backed overview, sessions and turns including child usage and zero-token failures', async ({
  onTestFinished
}) => {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'morty-reports-')))
  onTestFinished(() => rm(home, { recursive: true, force: true }))
  await seedFixtures(home, 'normal')
  const root = join(home, '.config', 'aipro')
  const load = createAiproProvider(join(root, 'sessions'), join(root, 'storage', 'session'))
  const { sessions } = await load()
  const histories = await Promise.all(sessions.map((s) => load.history(s.id)))
  const today = localDay(Date.now())
  const recorded = 41 * (10500 + 10600) + 10500
  for (const excludeCache of [false, true]) {
    const scope = selectUsage(sessions, today, '全部', excludeCache)
    const overview = makeReport(scope)
    const report = sessionsReport(scope, { search: '' })
    const total = excludeCache ? recorded - 83 * 6000 : recorded
    expect(overview).toMatchObject({ sessions: 42, total, totals: { calls: 85, failedCalls: 2 } })
    expect(report).toMatchObject({ sessions: 42, total })
    const turns = histories.flatMap((history) => {
      if (!history) throw new Error('Missing session history')
      return sessionDetail(history, excludeCache).turns
    })
    expect(turns.reduce((sum, turn) => sum + (turn.total ?? 0), 0)).toBe(total)
  }
})
