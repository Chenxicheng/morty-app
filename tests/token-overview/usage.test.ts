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
