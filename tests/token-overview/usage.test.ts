import { afterEach, expect, it } from 'vitest'
import { mkdtemp, mkdir, writeFile, appendFile, rm, realpath, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createUsageStore,
  InvalidUsage,
  MissingSessions
} from '../../src/features/token-overview/main/usage-store'
import { compact, makeReport } from '../../src/features/token-overview/renderer/report'

const roots: string[] = []
async function directory(): Promise<string> {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'aipro-test-')))
  roots.push(root)
  return root
}
afterEach(async () => {
  await Promise.all(roots.splice(0).map((p) => rm(p, { recursive: true, force: true })))
})
function message(id: string, input: number, agent = 'main'): string {
  return JSON.stringify({
    type: 'message.put',
    message: {
      id,
      sessionId: 'same-session',
      role: 'assistant',
      agent,
      modelId: 'model',
      time: { created: new Date(2026, 11, 2, 8).getTime() },
      tokens: { input, output: 5, reasoning: 2, cache: { read: 3, write: 0 } }
    }
  })
}

it('replaces changed files, removes deleted contributions and counts a parent and child session once', async () => {
  const root = await directory()
  await mkdir(join(root, 'tasks'))
  const parent = join(root, 'parent.jsonl'),
    child = join(root, 'tasks', 'child.jsonl')
  await writeFile(parent, message('a', 1) + '\n' + message('a', 10) + '\n')
  await writeFile(child, message('b', 4, 'child') + '\n')
  const load = createUsageStore(root)
  const first = await load()
  expect(await load()).toBe(first)
  const report = makeReport(first.groups, '2026-12-07', '近 7 天')
  expect([
    report.total,
    report.sessions,
    report.totals.replies,
    report.totals.read,
    report.model.length
  ]).toEqual([24, 1, 2, 6, 1])
  expect(report.buckets.reduce((sum, b) => sum + b.input + b.output, 0)).toBe(24)
  expect(makeReport(first.groups, '2026-12-07', '今天').totals.replies).toBe(0)
  const partial = message('a', 25)
  await appendFile(parent, partial.slice(0, 21))
  expect(makeReport((await load()).groups, '2026-12-07', '全部').total).toBe(24)
  await appendFile(parent, partial.slice(21) + '\n')
  await rm(child)
  expect(makeReport((await load()).groups, '2026-12-07', '全部').total).toBe(30)
  await writeFile(parent, 'broken\n')
  await expect(load()).rejects.toBeInstanceOf(InvalidUsage)
  await writeFile(parent, message('c', 8))
  expect(makeReport((await load()).groups, '2026-12-07', '全部').total).toBe(13)
})
it('distinguishes missing and empty directories and skips symlinks to external logs', async () => {
  const dir = await directory(),
    root = join(dir, 'sessions'),
    load = createUsageStore(root)
  await expect(load()).rejects.toBeInstanceOf(MissingSessions)
  await mkdir(root)
  if (process.platform !== 'win32') {
    const outside = join(dir, 'outside.jsonl')
    await writeFile(outside, message('outside', 99))
    await symlink(outside, join(root, 'link.jsonl'))
  }
  const [a, b] = await Promise.all([load(), load()])
  expect(a).toBe(b)
  expect(a.groups).toEqual([])
})

it.each(['broken', '{"type":}', JSON.stringify({ type: 'message.put', message: { role: null } })])(
  'rejects malformed records even without a trailing newline: %s',
  async (record) => {
    const root = await directory()
    await writeFile(join(root, 'invalid.jsonl'), record)
    await expect(createUsageStore(root)()).rejects.toBeInstanceOf(InvalidUsage)
  }
)

it('counts one ended call per final message, including zero-usage failures and retried successes', async () => {
  const root = await directory()
  const path = join(root, 'calls.jsonl')
  const base = JSON.parse(message('retry', 10)).message
  const zero = { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } }
  const events = [
    { ...base, tokens: zero, finish: 'error', error: { code: 429 } },
    { ...base, finish: 'tool-calls' },
    { ...base, id: 'failed', tokens: zero, finish: 'error' },
    { ...base, id: 'done', tokens: zero, time: { ...base.time, completed: base.time.created } },
    { ...base, id: 'pending', tokens: zero }
  ]
  await writeFile(
    path,
    events.map((m) => JSON.stringify({ type: 'message.put', message: m })).join('\n')
  )
  const snapshot = await createUsageStore(root)()
  const report = makeReport(snapshot.groups, '2026-12-07', '全部')
  expect(report.totals).toMatchObject({
    calls: 3,
    failedCalls: 1,
    replies: 1,
    input: 10,
    output: 5
  })
})

it('formats token counts in powers of one thousand', () => {
  expect([0, 999, 1000, 741000, 6400000, 114000000, 1e9, 1e12].map(compact.format)).toEqual([
    '0',
    '999',
    '1K',
    '741K',
    '6.4M',
    '114M',
    '1B',
    '1T'
  ])
})

it('uses the selected input for totals, time buckets, model order and shares', async () => {
  const root = await directory()
  const cached = JSON.parse(message('cached', 100))
  cached.message.tokens.cache.read = 90
  const other = JSON.parse(message('other', 40))
  other.message.modelId = 'second'
  other.message.tokens.cache.read = 0
  const log = join(root, 'scope.jsonl')
  await writeFile(log, [cached, other].map((e) => JSON.stringify(e)).join('\n'))
  const load = createUsageStore(root)
  const { groups } = await load()
  const recorded = makeReport(groups, '2026-12-02', '今天')
  const estimate = makeReport(groups, '2026-12-02', '今天', true)
  expect([recorded.total, recorded.model[0].name]).toEqual([150, 'model'])
  expect([estimate.total, estimate.recordedInput, estimate.totals.read]).toEqual([60, 140, 90])
  expect(estimate.buckets[8]).toMatchObject({ input: 50, output: 10, read: 90 })
  expect(estimate.model.map((r) => [r.name, r.total, r.share])).toEqual([
    ['second', 45, 0.75],
    ['model', 15, 0.25]
  ])
  expect(makeReport(groups, '2026-12-02', '今天').total).toBe(150)

  for (const cache of [
    { read: 51, write: 0 },
    { read: 0, write: 1 }
  ]) {
    const incompatible = JSON.parse(message('extra', 50))
    incompatible.message.tokens.cache = cache
    await writeFile(log, [cached, other, incompatible].map((e) => JSON.stringify(e)).join('\n'))
    const fallback = makeReport((await load()).groups, '2026-12-02', '今天', true)
    expect([fallback.canEstimateUncached, fallback.excludingCache, fallback.total]).toEqual([
      false,
      false,
      205
    ])
    expect(makeReport((await load()).groups, '2026-12-03', '今天', true).canEstimateUncached).toBe(
      true
    )
  }
})
