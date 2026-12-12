import type { FileHandle } from 'node:fs/promises'
import { basename } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { readTree, type Files, MissingSessions } from './files'

const count = z.number().int().nonnegative()
const timestamp = z.number().int().min(0).max(253402300799999)
const reply = z.object({
  id: z.string(),
  sessionId: z.string(),
  modelId: z.string(),
  taskId: z.string().optional(),
  time: z.object({ created: timestamp, completed: timestamp.nullish() }),
  finish: z.string().nullish(),
  error: z.unknown().transform(Boolean).default(false),
  tokens: z.object({
    input: count,
    output: count,
    reasoning: count,
    cache: z.object({ read: count, write: count })
  })
})
const eventSchema = z.object({ type: z.string(), message: z.unknown().optional() })
const header = z.object({
  sessionId: z.string(),
  taskId: z.string().optional(),
  fileId: z.string().optional()
})
const link = z.object({ taskId: z.string(), fileId: z.string() })

export class InvalidUsage extends Error {}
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
    if (event.data.type === 'session') {
      const parsed = header.safeParse(value)
      if (!parsed.success) throw new InvalidUsage(diagnosticName + ' line ' + lineNumber)
      fileHeader = parsed.data
      return
    }
    if (event.data.type === 'agent-history.link' && fileHeader) {
      const parsed = link.safeParse(value)
      if (!parsed.success) throw new InvalidUsage(diagnosticName + ' line ' + lineNumber)
      links.set(JSON.stringify([fileHeader.sessionId, parsed.data.taskId]), parsed.data.fileId)
      return
    }
    if (event.data.type !== 'message.put') return
    const m = event.data.message
    if (!m || typeof m !== 'object' || !('role' in m) || typeof m.role !== 'string')
      throw new InvalidUsage(diagnosticName + ' line ' + lineNumber)
    if (m.role === 'user') {
      const input = user.safeParse(m)
      if (input.success) session(input.data.sessionId, input.data.time.created, !!input.data.taskId)
      return
    }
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

function collect(
  logs: Files<Log>,
  metadataFiles: Files<Metadata | null>,
  previous: Snapshot
): SourceSession[] {
  const added = new Map(previous.sessions.map((session) => [session.id, session.addedRevision]))
  const byId = new Map<string, Metadata>()
  for (const { value } of metadataFiles.values()) if (value) byId.set(value.id, value)
  const linked = new Map<string, string>()
  for (const { value } of logs.values())
    for (const [key, file] of value.links) linked.set(key, file)
  const sessions = new Map<string, SourceSession>()
  const mainStarts = new Map<string, number>()
  for (const { value } of logs.values()) {
    const task = value.header
    if (task?.taskId && task.fileId) {
      const current = linked.get(JSON.stringify([task.sessionId, task.taskId]))
      if (current && task.fileId !== current) continue
    }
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

export function createAiproProvider(root: string, metadataRoot?: string): () => Promise<Snapshot> {
  let logs: Files<Log> = new Map()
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
    const sessions = collect(next, nextMeta, snapshot)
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
  return () =>
    (pending ??= scan().finally(() => {
      pending = undefined
    }))
}
