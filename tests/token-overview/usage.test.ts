import { afterEach, expect, it } from 'vitest'
import { mkdtemp, mkdir, writeFile, appendFile, rm, realpath, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createAiproProvider,
  InvalidUsage,
  type SourceSession
} from '../../src/providers/aipro/provider'
import { MissingSessions } from '../../src/providers/aipro/files'
import { compact } from '../../src/features/usage/renderer/format'
import { selectUsage } from '../../src/features/usage/main/scope'
import { makeReport } from '../../src/features/token-overview/main/report'
import type { Period, OverviewReport } from '../../src/features/usage/shared/usage'
function overview(
  items: SourceSession[],
  today: string,
  period: Period,
  exclude = false
): OverviewReport {
  return makeReport(selectUsage(items, today, period, exclude))
}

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
  const load = createAiproProvider(root)
  const first = await load()
  expect(await load()).toBe(first)
  const report = overview(first.sessions, '2026-12-07', '近 7 天')
  expect([
    report.total,
    report.sessions,
    report.totals.replies,
    report.totals.read,
    report.model.length
  ]).toEqual([24, 1, 2, 6, 1])
  expect(report.buckets.reduce((sum, b) => sum + b.input + b.output, 0)).toBe(24)
  expect(overview(first.sessions, '2026-12-07', '今天').totals.replies).toBe(0)
  const partial = message('a', 25)
  await appendFile(parent, partial.slice(0, 21))
  expect(overview((await load()).sessions, '2026-12-07', '全部').total).toBe(24)
  await appendFile(parent, partial.slice(21) + '\n')
  await rm(child)
  expect(overview((await load()).sessions, '2026-12-07', '全部').total).toBe(30)
  await writeFile(parent, 'broken\n')
  await expect(load()).rejects.toBeInstanceOf(InvalidUsage)
  await writeFile(parent, message('c', 8))
  expect(overview((await load()).sessions, '2026-12-07', '全部').total).toBe(13)
})
it('only publishes a new revision when a file contributes different usage', async () => {
  const root = await directory()
  const load = createAiproProvider(root)
  const log = join(root, 'session.jsonl')
  const other = join(root, 'other.jsonl')
  const ignored = '{"type":"other"}\n'
  await writeFile(log, message('a', 10) + '\n')
  const first = await load()
  await appendFile(log, ignored)
  expect(await load()).toBe(first)
  await writeFile(other, ignored)
  expect(await load()).toBe(first)
  await rm(other)
  expect(await load()).toBe(first)
  const update = message('a', 20)
  await appendFile(log, update.slice(0, 21))
  expect(await load()).toBe(first)
  await appendFile(log, update.slice(21) + '\n')
  const changed = await load()
  expect(changed.revision).toBe(first.revision + 1)
  expect(changed.sessions[0].steps[0].input).toBe(20)
  await rm(log)
  await writeFile(other, ignored)
  expect(await load()).toEqual({ revision: changed.revision + 1, sessions: [], metadataIssues: 0 })
})

it('flags a single excessive cache read even when other inputs hide it in the total', async () => {
  const root = await directory()
  await writeFile(join(root, 'usage.jsonl'), [message('a', 1), message('b', 100)].join('\n'))
  const { sessions } = await createAiproProvider(root)()
  const report = overview(sessions, '2026-12-02', '今天', true)
  expect(report).toMatchObject({ readExceedsInput: true, excludingCache: false, total: 111 })
  expect(overview(sessions, '2026-12-03', '今天').readExceedsInput).toBe(false)
})

it('distinguishes missing and empty directories and skips symlinks to external logs', async () => {
  const dir = await directory(),
    root = join(dir, 'sessions'),
    load = createAiproProvider(root)
  await expect(load()).rejects.toBeInstanceOf(MissingSessions)
  await mkdir(root)
  if (process.platform !== 'win32') {
    const outside = join(dir, 'outside.jsonl')
    await writeFile(outside, message('outside', 99))
    await symlink(outside, join(root, 'link.jsonl'))
  }
  const [a, b] = await Promise.all([load(), load()])
  expect(a).toBe(b)
  expect(a.sessions).toEqual([])
})

it.each(['broken', '{"type":}', JSON.stringify({ type: 'message.put', message: { role: null } })])(
  'rejects malformed records even without a trailing newline: %s',
  async (record) => {
    const root = await directory()
    await writeFile(join(root, 'invalid.jsonl'), record)
    await expect(createAiproProvider(root)()).rejects.toBeInstanceOf(InvalidUsage)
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
  const snapshot = await createAiproProvider(root)()
  const report = overview(snapshot.sessions, '2026-12-07', '全部')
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
  const load = createAiproProvider(root)
  const { sessions } = await load()
  const recorded = overview(sessions, '2026-12-02', '今天')
  const estimate = overview(sessions, '2026-12-02', '今天', true)
  expect([recorded.total, recorded.model[0].name]).toEqual([150, 'model'])
  expect([estimate.total, estimate.recordedInput, estimate.totals.read]).toEqual([60, 140, 90])
  expect(estimate.buckets[8]).toMatchObject({ input: 50, output: 10, read: 90 })
  expect(estimate.model.map((r) => [r.name, r.total, r.share])).toEqual([
    ['second', 45, 0.75],
    ['model', 15, 0.25]
  ])
  expect(overview(sessions, '2026-12-02', '今天').total).toBe(150)

  for (const cache of [
    { read: 51, write: 0 },
    { read: 0, write: 1 }
  ]) {
    const incompatible = JSON.parse(message('extra', 50))
    incompatible.message.tokens.cache = cache
    await writeFile(log, [cached, other, incompatible].map((e) => JSON.stringify(e)).join('\n'))
    const fallback = overview((await load()).sessions, '2026-12-02', '今天', true)
    expect([fallback.canEstimateUncached, fallback.excludingCache, fallback.total]).toEqual([
      false,
      false,
      205
    ])
    expect(overview((await load()).sessions, '2026-12-03', '今天', true).canEstimateUncached).toBe(
      true
    )
  }
})
