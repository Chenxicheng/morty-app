import type { FileHandle } from 'node:fs/promises'
import { basename } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { readTree, readFile, type Files, MissingSessions } from './files'
import { readEvents, InvalidUsage, reply, timestamp } from './events'
import { readHistory, type History } from './history'
import { createHash } from 'node:crypto'
export { InvalidUsage } from './events'

const eventSchema = z.object({ type: z.string(), message: z.unknown().optional() })
const header = z.object({
  sessionId: z.string(),
  taskId: z.string().optional(),
  fileId: z.string().optional()
})
const link = z.object({ taskId: z.string(), fileId: z.string() })

export type Step = {
  model: string
  created: number
  completed?: number
  finish?: string
  error: boolean
  input: number
  output: number
  reasoning: number
  read: number
  write: number
}
export type SourceSession = {
  addedRevision: number
  id: string
  title?: string
  directory?: string
  created: number
  estimated: boolean
  steps: Step[]
}
export type Snapshot = { revision: number; sessions: SourceSession[]; metadataIssues: number }
type LogSession = { first: number; child: boolean; steps: Step[] }
type Log = {
  records: Map<string, LogSession>
  header?: z.infer<typeof header>
  links: Map<string, string>
}
const user = z.object({
  sessionId: z.string(),
  taskId: z.string().optional(),
  time: z.object({ created: timestamp })
})
const metadata = z.object({
  id: z.string(),
  title: z.string().trim().min(1).nullish().catch(null),
  directory: z.string().min(1).nullish().catch(null),
  time: z.object({ created: timestamp }).nullish().catch(null)
})
type Metadata = z.infer<typeof metadata>

async function readMetadata(handle: FileHandle, path: string): Promise<Metadata | null> {
  const text = await handle.readFile('utf8')
  try {
    const parsed = metadata.safeParse(JSON.parse(text))
    return parsed.success && parsed.data.id === basename(path, '.json') ? parsed.data : null
  } catch (error) {
    if (error instanceof SyntaxError) return null
    throw error
  }
}

async function summarizeFile(handle: FileHandle, path: string): Promise<Log> {
  const log = new Map<string, LogSession>()
  const links = new Map<string, string>()
  let fileHeader: z.infer<typeof header> | undefined
  function session(id: string, created: number, child: boolean): LogSession {
    if (fileHeader && fileHeader.sessionId !== id) throw new InvalidUsage('session ID mismatch')
    const record = log.get(id) ?? {
      first: created,
      child: child || !!fileHeader?.taskId,
      steps: []
    }
    record.first = Math.min(record.first, created)
    log.set(id, record)
    return record
  }
  const latest = new Map<string, z.infer<typeof reply>>()
  await readEvents(handle, path, (value, location) => {
    const event = eventSchema.safeParse(value)
    if (!event.success) throw new InvalidUsage(location)
    if (event.data.type === 'session') {
      const parsed = header.safeParse(value)
      if (!parsed.success) throw new InvalidUsage(location)
      fileHeader = parsed.data
      return
    }
    if (event.data.type === 'agent-history.link' && fileHeader) {
      const parsed = link.safeParse(value)
      if (!parsed.success) throw new InvalidUsage(location)
      links.set(JSON.stringify([fileHeader.sessionId, parsed.data.taskId]), parsed.data.fileId)
      return
    }
    if (event.data.type !== 'message.put') return
    const m = event.data.message
    if (!m || typeof m !== 'object' || !('role' in m) || typeof m.role !== 'string')
      throw new InvalidUsage(location)
    if (m.role === 'user') {
      const input = user.safeParse(m)
      if (input.success) session(input.data.sessionId, input.data.time.created, !!input.data.taskId)
      return
    }
    if (m.role !== 'assistant') return
    const parsed = reply.safeParse(m)
    if (!parsed.success) throw new InvalidUsage(location)
    latest.set(JSON.stringify([parsed.data.sessionId, parsed.data.id]), parsed.data)
  })
  for (const m of latest.values()) {
    const { input, output, reasoning, cache } = m.tokens
    session(m.sessionId, m.time.created, !!m.taskId).steps.push({
      model: m.modelId,
      created: m.time.created,
      completed: m.time.completed ?? undefined,
      finish: m.finish ?? undefined,
      error: m.error,
      input,
      output,
      reasoning,
      read: cache.read,
      write: cache.write
    })
  }
  return { records: log, header: fileHeader, links }
}

function currentLogs(logs: Files<Log>): Files<Log> {
  const linked = new Map<string, string>()
  for (const { value } of logs.values())
    for (const [key, file] of value.links) linked.set(key, file)
  const current = new Map(logs)
  for (const [path, { value }] of logs) {
    const task = value.header
    if (!task?.taskId || !task.fileId) continue
    const file = linked.get(JSON.stringify([task.sessionId, task.taskId]))
    if (file && file !== task.fileId) current.delete(path)
  }
  return current
}

function collect(
  logs: Files<Log>,
  metadataFiles: Files<Metadata | null>,
  previous: Snapshot
): SourceSession[] {
  const added = new Map(previous.sessions.map((session) => [session.id, session.addedRevision]))
  const byId = new Map<string, Metadata>()
  for (const { value } of metadataFiles.values()) if (value) byId.set(value.id, value)
  const sessions = new Map<string, SourceSession>()
  const mainStarts = new Map<string, number>()
  for (const { value } of logs.values()) {
    for (const [id, log] of value.records) {
      const meta = byId.get(id)
      const item = sessions.get(id) ?? {
        id,
        addedRevision: added.get(id) ?? previous.revision + 1,
        title: meta?.title ?? undefined,
        directory: meta?.directory ?? undefined,
        created: log.first,
        estimated: !meta?.time,
        steps: []
      }
      if (!log.child) mainStarts.set(id, Math.min(mainStarts.get(id) ?? log.first, log.first))
      item.created = meta?.time?.created ?? mainStarts.get(id) ?? Math.min(item.created, log.first)
      for (const step of log.steps) item.steps.push(step)
      sessions.set(id, item)
    }
  }
  return [...sessions.values()]
}

function unchanged<T>(next: Files<T>, previous: Files<T>): boolean {
  if (next.size !== previous.size) return false
  for (const [path, file] of next) if (file !== previous.get(path)) return false
  return true
}

type Provider = (() => Promise<Snapshot>) & {
  history: (id: string, previous?: string) => Promise<History | null | undefined>
}
export function createAiproProvider(root: string, metadataRoot?: string): Provider {
  let logs: Files<Log> = new Map()
  let active: Files<Log> = new Map()
  let meta: Files<Metadata | null> = new Map()
  let snapshot: Snapshot = { revision: 0, sessions: [], metadataIssues: 0 }
  let pending: Promise<Snapshot> | undefined
  async function scan(): Promise<Snapshot> {
    const next = await readTree(root, '.jsonl', logs, summarizeFile)
    let metadataIssues = 0
    const nextMeta = metadataRoot
      ? await readTree(metadataRoot, '.json', meta, readMetadata).catch((error: unknown) => {
          if (!(error instanceof MissingSessions)) metadataIssues = 1
          return new Map<string, { stamp: string; value: Metadata | null }>()
        })
      : meta
    for (const { value } of nextMeta.values())
      if (!value || value.title === null || value.directory === null || value.time === null)
        metadataIssues++
    if (
      snapshot.revision &&
      unchanged(next, logs) &&
      unchanged(nextMeta, meta) &&
      metadataIssues === snapshot.metadataIssues
    )
      return snapshot
    active = currentLogs(next)
    const sessions = collect(active, nextMeta, snapshot)
    logs = next
    meta = nextMeta
    if (
      !snapshot.revision ||
      metadataIssues !== snapshot.metadataIssues ||
      !isDeepStrictEqual(sessions, snapshot.sessions)
    )
      snapshot = { revision: snapshot.revision + 1, sessions, metadataIssues }
    return snapshot
  }
  async function history(id: string, previous?: string): Promise<History | null | undefined> {
    const files = [...active].filter(
      ([, file]) => file.value.records.has(id) || file.value.header?.sessionId === id
    )
    if (!files.length) return null
    const stamps = files.map(([path, f]) => [path, f.stamp])
    const revision = (): string => createHash('sha256').update(JSON.stringify(stamps)).digest('hex')
    if (previous && previous === revision()) return undefined
    const threads: History['threads'] = []
    for (const [path] of files) {
      const file = await readFile(path, new Map(), (handle) => readHistory(handle, path, id))
      stamps[threads.length][1] = file.stamp
      threads.push(file.value)
    }
    return { revision: revision(), threads }
  }
  const load = (): Promise<Snapshot> =>
    (pending ??= scan().finally(() => {
      pending = undefined
    }))
  return Object.assign(load, { history })
}
