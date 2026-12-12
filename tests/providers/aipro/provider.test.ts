import { afterEach, expect, it } from 'vitest'
import { mkdtemp, realpath, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createAiproProvider } from '../../../src/providers/aipro/provider'

const roots: string[] = []
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
})
async function fixture(): Promise<{ root: string; metadata: string }> {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'provider-')))
  roots.push(root)
  const metadata = join(root, 'metadata')
  await mkdir(metadata)
  await writeFile(
    join(root, 'main.jsonl'),
    JSON.stringify({
      type: 'message.put',
      message: {
        sessionId: 's',
        id: 'm',
        role: 'assistant',
        time: { created: 25, completed: 45 },
        modelId: 'model',
        tokens: { input: 10, output: 1, reasoning: 0, cache: { read: 3, write: 0 } },
        finish: 'stop',
        text: 'private'
      }
    })
  )
  return { root, metadata }
}

it('keeps valid metadata and reports broken fields without losing usage', async () => {
  const { root, metadata } = await fixture()
  const load = createAiproProvider(root, metadata)
  const file = join(metadata, 's.json')
  await writeFile(
    file,
    JSON.stringify({ id: 's', title: 'First', directory: 123, time: { created: 10 } })
  )
  const first = await load()
  expect(first).toMatchObject({
    metadataIssues: 1,
    sessions: [{ title: 'First', created: 10, steps: [{ input: 10 }] }]
  })
  expect(first.sessions[0].directory).toBeUndefined()
  await writeFile(
    file,
    JSON.stringify({ id: 's', title: 'Renamed', directory: '/demo', time: { created: 10 } })
  )
  const second = await load()
  expect(second).toMatchObject({
    revision: first.revision + 1,
    metadataIssues: 0,
    sessions: [{ title: 'Renamed', directory: '/demo' }]
  })
  expect(second.sessions[0].steps).toEqual(first.sessions[0].steps)
})

it('uses the child file header for ownership and prioritizes the first main message over an earlier child', async () => {
  const { root, metadata } = await fixture()
  await mkdir(join(root, 'agents'))
  const child = join(root, 'agents', 'child.jsonl')
  await writeFile(
    child,
    [
      { type: 'session', version: 2, sessionId: 's', taskId: 'task', fileId: 'child' },
      {
        type: 'message.put',
        message: {
          id: 'child-msg',
          sessionId: 's',
          role: 'assistant',
          time: { created: 5, completed: 8 },
          modelId: 'B',
          finish: 'stop',
          tokens: { input: 4, output: 2, reasoning: 0, cache: { read: 0, write: 0 } }
        }
      }
    ]
      .map((line) => JSON.stringify(line))
      .join('\n')
  )
  const load = createAiproProvider(root, metadata)
  const snapshot = await load()
  expect(snapshot.sessions).toHaveLength(1)
  expect(snapshot.sessions[0]).toMatchObject({ id: 's', estimated: true, created: 25 })
  expect(snapshot.sessions[0].steps).toHaveLength(2)
  await rm(join(root, 'main.jsonl'))
  expect((await load()).sessions[0].created).toBe(5)
})

it('counts only the linked history when a task replaces its history file', async () => {
  const { root, metadata } = await fixture()
  const header = { type: 'session', sessionId: 's', version: 2 }
  const records = [
    header,
    ...['old', 'current'].map((fileId) => ({ type: 'agent-history.link', taskId: 'job', fileId }))
  ]
  await writeFile(
    join(root, 'main.jsonl'),
    records.map((record) => JSON.stringify(record)).join('\n')
  )
  for (const [fileId, input] of [
    ['old', 10],
    ['current', 20]
  ] as const) {
    await writeFile(
      join(root, fileId + '.jsonl'),
      [
        { ...header, taskId: 'job', fileId },
        {
          type: 'message.put',
          message: {
            id: 'same',
            sessionId: 's',
            role: 'assistant',
            taskId: 'job',
            modelId: 'demo',
            time: { created: 42 },
            tokens: { input, output: 1, reasoning: 0, cache: { read: 0, write: 0 } }
          }
        }
      ]
        .map((record) => JSON.stringify(record))
        .join('\n')
    )
  }
  const { sessions } = await createAiproProvider(root, metadata)()
  expect(sessions[0].steps.map((step) => step.input)).toEqual([20])
})
