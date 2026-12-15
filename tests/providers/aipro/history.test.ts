import { mkdtemp, realpath, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it, expect, afterEach } from 'vitest'
import { createAiproProvider } from '../../../src/providers/aipro/provider'

let root: string
async function fixture(): Promise<ReturnType<typeof createAiproProvider>> {
  root = await realpath(await mkdtemp(join(tmpdir(), 'morty-history-')))
  return createAiproProvider(root)
}
afterEach(async () => rm(root, { recursive: true, force: true }))
const header = { type: 'session', sessionId: 's' }
const input = { id: 'question', role: 'user', time: { created: 1 }, sessionId: 's' }
const reply = {
  id: 'reply',
  role: 'assistant',
  parentId: 'question',
  sessionId: 's',
  time: { created: 2, completed: 3 },
  modelId: 'demo',
  finish: 'stop',
  tokens: { input: 100, output: 10, reasoning: 8, cache: { read: 40, write: 0 } }
}
const message = (m: object): object => ({ type: 'message.put', message: m })
const text = (messageId: string, text: string, id = 'p'): object => ({
  type: 'part.put',
  part: { id, messageId, type: 'text', text, sessionId: 's' }
})
const save = (file: string, events: object[]): Promise<void> =>
  writeFile(join(root, file + '.jsonl'), events.map((e) => JSON.stringify(e)).join('\n'))

it('reads only the requested history and replays edits, clears and text-only revisions', async () => {
  const load = await fixture()
  const events = [
    header,
    message(input),
    text('question', '**raw**'),
    message(reply),
    text('reply', 'deleted'),
    { type: 'message.clear-parts', messageId: 'reply' },
    text('reply', 'partial', 'answer'),
    text('reply', 'final', 'answer')
  ]
  await save('arbitrary', events)
  const snapshot = await load()
  expect(JSON.stringify(snapshot)).not.toContain('**raw**')
  const first = await load.history('s')
  expect(first?.threads[0].messages.map((m) => m.parts)).toEqual([
    [{ type: 'text', text: '**raw**' }],
    [{ type: 'text', text: 'final' }]
  ])
  expect(await load.history('../arbitrary')).toBeNull()
  await save('arbitrary', [...events, text('reply', 'updated', 'answer')])
  expect((await load()).revision).toBe(snapshot.revision)
  const next = await load.history('s')
  expect(next?.revision).not.toBe(first?.revision)
  expect(next?.threads[0].messages[1].parts[0]).toEqual({ type: 'text', text: 'updated' })
})

it('keeps the current child history and final tool state, excluding provider echoes', async () => {
  const load = await fixture()
  const tool = {
    type: 'tool',
    sessionId: 's',
    id: 't',
    messageId: 'reply',
    callId: 'call',
    tool: 'Agent'
  }
  await save('parent', [
    header,
    message(input),
    message(reply),
    { type: 'part.put', part: { ...tool, state: { status: 'running' } } },
    {
      type: 'part.put',
      part: {
        ...tool,
        state: {
          status: 'completed',
          input: { description: 'Review' },
          output: 'ok',
          metadata: { taskId: 'job', private: 'hidden' }
        }
      }
    },
    {
      type: 'agent-run.put',
      run: {
        id: 'job',
        sessionId: 's',
        parentCallId: 'call',
        description: 'Review',
        status: 'completed'
      }
    },
    { type: 'agent-history.link', taskId: 'job', fileId: 'current' }
  ])
  for (const fileId of ['old', 'current'])
    await save(fileId, [
      { ...header, taskId: 'job', fileId },
      message({ ...reply, taskId: 'job' }),
      text('reply', fileId)
    ])
  await load()
  const history = await load.history('s')
  expect(history?.threads).toHaveLength(2)
  expect(history?.threads.find((t) => t.taskId === 'job')?.messages[0].parts).toEqual([
    { type: 'text', text: 'current' }
  ])
  const main = history?.threads.find((t) => !t.taskId)
  expect(main?.messages[1].parts).toMatchObject([
    { type: 'tool', callId: 'call', state: { status: 'completed', output: 'ok' } }
  ])
  expect(main?.runs).toMatchObject([{ id: 'job', parentCallId: 'call' }])
  expect(JSON.stringify(history)).not.toContain('hidden')
})

it('does not label changed output with the previous scan revision', async () => {
  const load = await fixture()
  await save('changing', [header, message(input), message(reply)])
  await load()
  const first = await load.history('s')
  await save('changing', [header, message(input), message(reply), text('reply', 'changed')])
  expect((await load.history('s'))?.revision).not.toBe(first?.revision)
})
it('keeps invalid user dates away from the renderer', async () => {
  const load = await fixture()
  await save('invalid-date', [
    header,
    message({ ...input, time: { created: 1e16 } }),
    message(reply)
  ])
  await load()
  expect((await load.history('s'))?.threads[0].messages.map((m) => m.id)).toEqual(['reply'])
})

it('keeps the latest reasoning text in place and discards cleared content and provider echoes', async () => {
  const load = await fixture()
  const thought = (id: string, text: string): object => ({
    type: 'part.put',
    part: {
      type: 'reasoning',
      id,
      sessionId: 's',
      messageId: 'reply',
      text,
      time: { start: 4, end: 1254 },
      providerEcho: 'never expose'
    }
  })
  await save('thoughts', [
    header,
    message(input),
    message(reply),
    thought('old', 'discarded'),
    { type: 'message.clear-parts', messageId: 'reply' },
    thought('r', 'draft'),
    text('reply', 'answer'),
    thought('r', 'final')
  ])
  await load()
  const history = await load.history('s')
  expect(history?.threads[0].messages[1].parts).toEqual([
    { type: 'reasoning', id: 'r', text: 'final', time: { start: 4, end: 1254 } },
    { type: 'text', text: 'answer' }
  ])
})
