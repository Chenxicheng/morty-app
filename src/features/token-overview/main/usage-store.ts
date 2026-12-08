import { open, readdir, realpath, lstat, type FileHandle } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { z } from 'zod'
import { addCounts, emptyCounts, type Snapshot, type UsageGroup } from '../shared/usage'

const count = z.number().int().nonnegative()
const timestamp = z.number().int().min(0).max(253402300799999)
const reply = z.object({
  id: z.string(),
  sessionId: z.string(),
  modelId: z.string(),
  agent: z.string(),
  time: z.object({ created: timestamp, completed: timestamp.nullish() }),
  finish: z.string().nullish(),
  error: z.unknown().transform(Boolean).optional(),
  tokens: z.object({
    input: count,
    output: count,
    reasoning: count,
    cache: z.object({ read: count, write: count })
  })
})
const eventSchema = z.object({ type: z.string(), message: z.unknown().optional() })
type FileGroup = Omit<UsageGroup, 'session'> & { session: string }
type FileSummary = { stamp: string; groups: FileGroup[] }
const localDate = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
})
export class InvalidUsage extends Error {}
export class MissingSessions extends Error {}
export class InvalidUsagePath extends Error {}

async function summarizeFile(handle: FileHandle, path: string): Promise<FileGroup[]> {
  const latest = new Map<string, z.infer<typeof reply>>()
  let lineNumber = 0
  const name = basename(path)
  const diagnosticName = /^[a-f0-9-]{36}\.jsonl$/i.test(name) ? name : 'session.jsonl'
  function consume(line: string, trailing: boolean): void {
    lineNumber++
    if (!line.trim()) return
    let value: unknown
    try {
      value = JSON.parse(line)
    } catch (error) {
      if (trailing && error instanceof SyntaxError) {
        const position = / at position (\d+) \(line \d+ column \d+\)$/.exec(error.message)
        if (
          error.message === 'Unexpected end of JSON input' ||
          Number(position?.[1]) === line.length
        )
          return
      }
      throw new InvalidUsage(diagnosticName + ' line ' + lineNumber)
    }
    const event = eventSchema.safeParse(value)
    if (!event.success) throw new InvalidUsage(diagnosticName + ' line ' + lineNumber)
    if (event.data.type !== 'message.put') return
    const m = event.data.message
    if (!m || typeof m !== 'object' || !('role' in m) || typeof m.role !== 'string')
      throw new InvalidUsage(diagnosticName + ' line ' + lineNumber)
    if (m.role !== 'assistant') return
    const parsed = reply.safeParse(m)
    if (!parsed.success) throw new InvalidUsage(diagnosticName + ' line ' + lineNumber)
    latest.set(JSON.stringify([parsed.data.sessionId, parsed.data.id]), parsed.data)
  }
  let tail = ''
  for await (const chunk of handle.createReadStream({ encoding: 'utf8' })) {
    const lines = (tail + chunk).split('\n')
    tail = lines.pop()!
    for (const line of lines) consume(line, false)
  }
  consume(tail, true)

  const groups = new Map<string, FileGroup>()
  for (const m of latest.values()) {
    const { input, output, reasoning, cache } = m.tokens
    const hasUsage = Boolean(input || output || reasoning || cache.read || cache.write)
    const ended = Boolean(m.finish) || m.time.completed != null
    if (!hasUsage && !ended) continue
    const date = new Date(m.time.created)
    const day = localDate.format(date)
    const hour = date.getHours()
    const key = JSON.stringify([m.sessionId, day, hour, m.agent, m.modelId])
    const group = groups.get(key) ?? {
      canEstimateUncached: true,
      session: m.sessionId,
      day,
      hour,
      model: m.modelId,
      agent: m.agent,
      ...emptyCounts()
    }
    if (cache.write > 0 || cache.read > input) group.canEstimateUncached = false
    addCounts(group, {
      input,
      output,
      reasoning,
      read: cache.read,
      write: cache.write,
      replies: Number(hasUsage),
      calls: Number(ended),
      failedCalls: Number(ended && (m.finish === 'error' || m.error === true))
    })
    groups.set(key, group)
  }
  return [...groups.values()]
}

export function createUsageStore(root: string): () => Promise<Snapshot> {
  let cache = new Map<string, FileSummary>()
  let snapshot: Snapshot = { revision: 0, groups: [] }
  let pending: Promise<Snapshot> | undefined

  async function scan(): Promise<Snapshot> {
    const canonical = await realpath(root).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') throw new MissingSessions()
      throw error
    })
    if (canonical !== root) throw new InvalidUsagePath('resolve sessions directory')
    const next = new Map<string, FileSummary>()
    const dirs = [root]
    let changed = false
    while (dirs.length) {
      const directory = dirs.pop()!
      if ((await realpath(directory)) !== directory)
        throw new InvalidUsagePath('resolve session subdirectory')
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        const path = join(directory, entry.name)
        if (entry.isDirectory()) dirs.push(path)
        if (!entry.isFile() || !entry.name.endsWith('.jsonl')) continue
        const info = await lstat(path, { bigint: true })
        const stamp = [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join('/')
        let file = cache.get(path)
        if (file?.stamp !== stamp) {
          const handle = await open(path, 'r')
          try {
            const actual = await handle.stat({ bigint: true })
            if (
              !actual.isFile() ||
              info.ino !== actual.ino ||
              info.dev !== actual.dev ||
              (await realpath(path)) !== path
            )
              throw new InvalidUsagePath('verify opened log')
            file = { stamp, groups: await summarizeFile(handle, path) }
          } finally {
            await handle.close()
          }
          changed = true
        }
        next.set(path, file)
      }
    }
    if (!changed && snapshot.revision && cache.size === next.size) return snapshot
    const sessions = new Map<string, number>()
    const groups: UsageGroup[] = []
    for (const file of next.values())
      for (const g of file.groups) {
        const session = sessions.get(g.session) ?? sessions.size + 1
        sessions.set(g.session, session)
        groups.push({ ...g, session })
      }
    cache = next
    snapshot = { revision: snapshot.revision + 1, groups }
    return snapshot
  }
  return () =>
    (pending ??= scan().finally(() => {
      pending = undefined
    }))
}
