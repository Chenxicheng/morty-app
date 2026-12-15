import { it, expect } from 'vitest'
import { sessionDetail, toolOutput } from '../../src/features/sessions/main/detail'
import type { History, Thread } from '../../src/providers/aipro/history'

const user = {
  role: 'user' as const,
  id: 'q',
  time: { created: 12 },
  sessionId: 's',
  parts: [{ type: 'text' as const, text: '**Question**' }]
}
const answer = {
  role: 'assistant' as const,
  id: 'a',
  sessionId: 's',
  parentId: 'q',
  time: { created: 22 },
  tokens: { input: 8000, output: 640, reasoning: 10, cache: { read: 500, write: 0 } },
  modelId: 'Main',
  error: false,
  finish: 'stop',
  parts: [{ type: 'text' as const, text: 'Result' }]
}
const call = {
  type: 'tool' as const,
  callId: 'spawn',
  tool: 'Agent',
  state: { input: {}, status: 'completed' }
}
const main: Thread = {
  messages: [user, { ...answer, parts: [call, ...answer.parts] }],
  runs: [
    { id: 'job', parentCallId: 'spawn', sessionId: 's', description: 'Review', status: 'completed' }
  ]
}
const child: Thread = {
  messages: [user, { ...answer, modelId: 'Child', tokens: { ...answer.tokens, input: 3560 } }],
  taskId: 'job',
  runs: []
}
const data: History = { revision: 'v', threads: [child, main] }
it('reports the main model, includes each delegated task once and applies cache preferences to the full history', () => {
  const view = sessionDetail(data, false)
  expect(view.turns[0]).toMatchObject({
    time: 12,
    question: '**Question**',
    answer: 'Result',
    model: 'Main',
    total: 12840,
    tasks: [{ id: 'job', title: 'Review', model: 'Child', total: 4200 }]
  })
  expect(view.tasks[0].turns[0].total).toBe(4200)
  expect(sessionDetail(data, true).turns[0].total).toBe(11840)
  const write = {
    ...answer,
    tokens: { ...answer.tokens, input: 3560, cache: { read: 500, write: 20 } }
  }
  const fallback = sessionDetail(
    { ...data, threads: [main, { ...child, messages: [user, write] }] },
    true
  )
  expect(fallback.cacheFallback).toBe(true)
  expect(fallback.turns[0].total).toBe(12840)
})

it('merges continuations and retains ordered progress and deferred tool outputs', () => {
  const tool = {
    ...call,
    tool: 'Skill',
    state: {
      status: 'completed',
      input: { name: 'review', password: 'secret-value' },
      output: 'one\ntwo\nthree\nfour\nfive\nsix\nseven'
    }
  }
  const thread: Thread = {
    runs: [],
    messages: [
      user,
      { ...answer, finish: 'length', parts: [{ type: 'text', text: 'progress' }, tool] },
      { ...user, internal: true, id: 'next' },
      {
        ...answer,
        id: 'end',
        parentId: 'next',
        parts: [{ type: 'text', text: 'Done token=secret-value' }]
      }
    ]
  }
  const view = sessionDetail({ revision: 'v', threads: [thread] }, false)
  expect(view.turns).toHaveLength(1)
  expect(view.turns[0]).toMatchObject({
    question: '**Question**',
    answer: 'Done token=secret-value',
    total: 17280,
    steps: [
      { type: 'progress', text: 'progress' },
      {
        type: 'tool',
        name: 'review',
        skill: true,
        output: '',
        outputVersion: expect.any(String)
      }
    ]
  })
  expect(view.turns[0].steps[1]).toMatchObject({ input: JSON.stringify(tool.state.input, null, 2) })
  expect(JSON.stringify(view)).not.toContain('seven')
})

it('only reveals the requested original output, preserving Unicode and both length limits', () => {
  const results = [
    'x'.repeat(589) + '\n12\n3\n4\n5\n6',
    '1\n2\n3\n4\n5\n6\n7',
    '🟢'.repeat(600) + 'extra password=private'
  ]
  const parts = results.map((output, i) => ({
    ...call,
    callId: String(i),
    tool: 'Read',
    state: { input: {}, status: 'completed', output }
  }))
  const history = { revision: 'v', threads: [{ messages: [user, { ...answer, parts }], runs: [] }] }
  expect(sessionDetail(history, false).turns[0].steps).toMatchObject([
    { output: results[0] },
    { outputVersion: expect.any(String), output: '' },
    { outputVersion: expect.any(String), output: '' }
  ])
  expect(toolOutput(history, '2')).toBe('🟢'.repeat(600) + 'extra password=private')
  expect(toolOutput(history, '2', 'unknown')).toBeNull()
})

it('preserves literal input values, headers, patches and error text for local display', () => {
  const tool = {
    ...call,
    tool: 'Edit',
    state: {
      status: 'error',
      input: {
        command: 'echo "password=synthetic-example"',
        nested: { apiKey: 'synthetic-example' }
      },
      error:
        'Authorization: Basic synthetic-example\nCookie: sid=synthetic-example; key=synthetic-example',
      metadata: {
        display: { result: { path: 'demo', patch: '+const apiKey = "synthetic-example"' } }
      }
    }
  }
  const history = {
    revision: 'r',
    threads: [{ messages: [user, { ...answer, parts: [tool] }], runs: [] }]
  }
  const view = sessionDetail(history, false)
  expect(view.turns[0].steps[0]).toMatchObject({
    input: JSON.stringify(tool.state.input, null, 2),
    output: tool.state.error,
    patch: tool.state.metadata.display.result.patch
  })
  expect(toolOutput(history, 'spawn')).toBe(tool.state.error)
})

it('keeps literal token examples and URLs with ports across text parts', () => {
  const parts = ['https://example.org:8080/data\n', 'api_', 'key=', 'synthetic-example'].map(
    (text) => ({
      type: 'text' as const,
      text
    })
  )
  const history = { revision: 'v', threads: [{ messages: [user, { ...answer, parts }], runs: [] }] }
  expect(sessionDetail(history, false).turns[0].answer).toBe(
    'https://example.org:8080/data\napi_key=synthetic-example'
  )
})

it('keeps a task with no known dispatch accessible without guessing a parent turn', () => {
  const result = sessionDetail(
    { revision: 'v', threads: [child, { runs: [], messages: [user, answer] }] },
    false
  )
  expect(result.turns[0]).toMatchObject({ tasks: [], total: 8640 })
  expect(result.unassigned).toMatchObject([{ id: 'job', total: 4200 }])
})

it('keeps thinking in sequence in the main thread and child without changing answers or token totals', () => {
  const thought = {
    type: 'reasoning' as const,
    id: 'r',
    text: '**Check**',
    time: { start: 10, end: 1450 }
  }
  const thread: Thread = {
    runs: [],
    messages: [
      user,
      {
        ...answer,
        parts: [
          thought,
          { ...call, tool: 'Read' },
          { ...thought, id: 'empty', text: '   ' },
          ...answer.parts
        ]
      }
    ]
  }
  const detail = sessionDetail(
    { revision: 'v', threads: [thread, { ...thread, taskId: 'job' }] },
    false
  )
  for (const turn of [detail.turns[0], detail.tasks[0].turns[0]]) {
    expect(turn).toMatchObject({
      answer: 'Result',
      total: 8640,
      steps: [
        { type: 'reasoning', text: '**Check**', durationMs: 1440 },
        { type: 'tool', name: 'Read' }
      ]
    })
  }
})

it('preserves the recorded shell exit code independently of the tool status', () => {
  const shell = {
    ...call,
    tool: 'Bash',
    state: {
      status: 'completed',
      input: { command: 'git diff --exit-code', timeout: 1500 },
      output: 'diff',
      metadata: { exitCode: 1 }
    }
  }
  const parts = [
    shell,
    { ...call, tool: 'Read', state: { ...call.state, input: { filePath: 'one.ts' } } }
  ]
  const view = sessionDetail(
    { revision: 'v', threads: [{ runs: [], messages: [user, { ...answer, parts }] }] },
    false
  )
  expect(view.turns[0].steps[0]).toMatchObject({
    command: 'git diff --exit-code',
    exitCode: 1,
    status: 'completed',
    input: JSON.stringify({ timeout: 1500 }, null, 2)
  })
  expect(view.turns[0].steps[1]).toMatchObject({ summary: 'one.ts' })
  expect(view.turns[0].steps[1]).not.toHaveProperty('exitCode', 0)
})
