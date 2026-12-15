import type { FileHandle } from 'node:fs/promises'
import { z } from 'zod'
import { readEvents, reply, timestamp } from './events'

const message = z.discriminatedUnion('role', [
  z.object({
    id: z.string(),
    role: z.literal('user'),
    sessionId: z.string(),
    internal: z.boolean().optional(),
    time: z.object({ created: timestamp })
  }),
  reply.extend({ role: z.literal('assistant'), parentId: z.string().optional() })
])
const tool = z.object({
  type: z.literal('tool'),
  tool: z.string(),
  callId: z.string(),
  state: z.object({
    status: z.string(),
    input: z.record(z.string(), z.unknown()).default({}),
    output: z.string().optional(),
    error: z.string().optional(),
    metadata: z
      .object({
        taskId: z.string().optional(),
        exitCode: z.number().int().optional().catch(undefined),
        display: z
          .object({
            exitCode: z.number().int().optional().catch(undefined),
            result: z.object({ path: z.string(), patch: z.string() }).nullish().catch(null)
          })
          .optional()
      })
      .optional()
  })
})
const identity = z.object({ id: z.string(), sessionId: z.string(), messageId: z.string() })
const reasoning = z.object({
  type: z.literal('reasoning'),
  id: z.string(),
  text: z.string(),
  time: z.object({ start: timestamp, end: timestamp }).optional().catch(undefined)
})
const part = z.discriminatedUnion('type', [
  identity.extend({ type: z.literal('text'), text: z.string() }),
  identity.extend(reasoning.shape),
  identity.extend(tool.shape)
])
const run = z.object({
  id: z.string(),
  sessionId: z.string(),
  parentCallId: z.string(),
  description: z.string(),
  status: z.string()
})
const record = z.discriminatedUnion('type', [
  z.object({ type: z.literal('session'), taskId: z.string().optional(), sessionId: z.string() }),
  z.object({ type: z.literal('agent-run.put'), run }),
  z.object({ type: z.literal('message.put'), message }),
  z.object({ type: z.literal('part.put'), part }),
  z.object({ type: z.literal('message.clear-parts'), messageId: z.string() })
])
type Part = { type: 'text'; text: string } | z.infer<typeof tool> | z.infer<typeof reasoning>
type HistoryMessage = z.infer<typeof message> & { parts: Part[] }
export type Thread = { taskId?: string; runs: z.infer<typeof run>[]; messages: HistoryMessage[] }
export type History = { revision: string; threads: Thread[] }

export async function readHistory(
  handle: FileHandle,
  path: string,
  sessionId: string
): Promise<Thread> {
  let taskId: string | undefined
  const runs = new Map<string, z.infer<typeof run>>()
  const messages = new Map<string, z.infer<typeof message>>()
  const parts = new Map<string, Map<string, Part>>()
  await readEvents(handle, path, (value) => {
    const parsed = record.safeParse(value)
    if (!parsed.success) return
    const e = parsed.data
    if (e.type === 'session') {
      if (e.sessionId !== sessionId) throw new Error('Session changed')
      taskId = e.taskId
      return
    }
    if (e.type === 'agent-run.put') {
      if (e.run.sessionId === sessionId) runs.set(e.run.id, e.run)
      return
    }
    if (e.type === 'message.clear-parts') {
      parts.delete(e.messageId)
      return
    }
    if (e.type === 'message.put') {
      if (e.message.sessionId === sessionId) messages.set(e.message.id, e.message)
      return
    }
    const p = e.part
    if (p.sessionId !== sessionId) return
    const group = parts.get(p.messageId) ?? new Map<string, Part>()
    group.set(
      p.id,
      p.type === 'tool'
        ? { type: p.type, tool: p.tool, callId: p.callId, state: p.state }
        : p.type === 'reasoning'
          ? { type: p.type, id: p.id, text: p.text, time: p.time }
          : { type: p.type, text: p.text }
    )
    parts.set(p.messageId, group)
  })
  return {
    taskId,
    runs: [...runs.values()],
    messages: [...messages.values()].map((m) => ({
      ...m,
      parts: [...(parts.get(m.id)?.values() ?? [])]
    }))
  }
}
