import { basename } from 'node:path'
import type { FileHandle } from 'node:fs/promises'
import { z } from 'zod'
export class InvalidUsage extends Error {}
const count = z.number().int().nonnegative()
export const timestamp = z.number().int().min(0).max(253402300799999)
export const reply = z.object({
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
export async function readEvents(
  handle: FileHandle,
  path: string,
  accept: (value: unknown, location: string) => void
): Promise<void> {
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
    accept(value, diagnosticName + ' line ' + lineNumber)
  }
  let tail = ''
  for await (const chunk of handle.createReadStream({ encoding: 'utf8' })) {
    const lines = (tail + chunk).split('\n')
    tail = lines.pop()!
    for (const line of lines) consume(line, false)
  }
  consume(tail, true)
}
