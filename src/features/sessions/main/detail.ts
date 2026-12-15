import { displayTool, outputFor } from './display'
import type { History, Thread } from '../../../providers/aipro/history'
import type { SessionDetail, TaskSummary, Turn } from '../shared/detail'

type Message = Thread['messages'][number]
function body(message: Message): string {
  return message.parts.flatMap((p) => (p.type === 'text' ? [p.text] : [])).join('')
}

function groupTurns(
  thread: Thread,
  excludingCache: boolean,
  children: Map<string, TaskSummary>
): Turn[] {
  const turns: Turn[] = []
  const parents = new Map<string, Turn>()
  const runs = new Map(thread.runs.map((run) => [run.parentCallId, run]))
  for (const m of thread.messages) {
    if (m.role === 'user' && m.internal && turns.length) {
      parents.set(m.id, turns[turns.length - 1])
      continue
    }
    let turn =
      m.role === 'assistant' ? (m.parentId ? parents.get(m.parentId) : turns.at(-1)) : undefined
    if (!turn) {
      turn = {
        id: m.id,
        time: m.time.created,
        question: m.role === 'user' && !m.internal ? body(m) : '',
        answer: '',
        steps: [],
        total: null,
        tasks: []
      }
      turns.push(turn)
      parents.set(m.role === 'assistant' ? (m.parentId ?? m.id) : m.id, turn)
    }
    if (m.role !== 'assistant') continue
    turn.model = m.modelId
    const { input, output, cache } = m.tokens
    turn.total = (turn.total ?? 0) + input + output - (excludingCache ? cache.read : 0)
    if (turn.answer) turn.steps.push({ type: 'progress', text: turn.answer })
    turn.answer = ''
    turn.issue =
      m.error || m.finish === 'error'
        ? '本次模型调用失败'
        : m.finish === 'length'
          ? '回复达到长度上限'
          : m.finish === 'tool-calls' || !m.finish
            ? '尚未记录最终回复'
            : undefined
    if (!turn.issue) turn.answer = body(m)
    let progress = ''
    for (const p of m.parts) {
      if (p.type === 'text') {
        if (turn.issue) progress += p.text
        continue
      }
      if (progress.trim()) turn.steps.push({ type: 'progress', text: progress })
      progress = ''
      if (p.type === 'reasoning') {
        if (p.text.trim())
          turn.steps.push({
            type: 'reasoning',
            id: m.id + '/' + p.id,
            text: p.text,
            durationMs: p.time && p.time.end >= p.time.start ? p.time.end - p.time.start : undefined
          })
        continue
      }
      const run = runs.get(p.callId)
      const id = run?.id ?? p.state.metadata?.taskId
      const child = id ? children.get(id) : undefined
      if (!id || (!run && !child)) {
        turn.steps.push(displayTool(p))
        continue
      }
      if (turn.tasks.some((t) => t.id === id)) continue
      turn.tasks.push({
        id,
        title: run?.description || child?.title || '子任务',
        status: run?.status ?? p.state.status,
        model: child?.model,
        total: child?.total ?? null
      })
      turn.total += child?.total ?? 0
    }
    if (progress.trim()) turn.steps.push({ type: 'progress', text: progress })
  }
  return turns
}

export function sessionDetail(history: History, excludeCache: boolean): SessionDetail {
  const cacheFallback =
    excludeCache &&
    history.threads.some((t) =>
      t.messages.some(
        (m) =>
          m.role === 'assistant' &&
          (m.tokens.cache.write > 0 || m.tokens.cache.read > m.tokens.input)
      )
    )
  const excludingCache = excludeCache && !cacheFallback
  const tasks: SessionDetail['tasks'] = []
  const children = new Map<string, TaskSummary>()
  for (const thread of history.threads) {
    if (!thread.taskId) continue
    const turns = groupTurns(thread, excludingCache, children)
    const summary: TaskSummary = {
      id: thread.taskId,
      title: '子任务 ' + (tasks.length + 1),
      status: '',
      model: turns.at(-1)?.model,
      total: turns.some((t) => t.total !== null)
        ? turns.reduce((n, t) => n + (t.total ?? 0), 0)
        : null
    }
    children.set(summary.id, summary)
    tasks.push({ id: summary.id, turns })
  }
  const turns = history.threads.flatMap((t) =>
    t.taskId ? [] : groupTurns(t, excludingCache, children)
  )
  for (const turn of turns) for (const task of turn.tasks) children.delete(task.id)
  return {
    turns,
    tasks,
    unassigned: [...children.values()],
    cacheFallback,
    excludingCache,
    revision: history.revision
  }
}

export function toolOutput(history: History, callId: string, taskId?: string): string | null {
  for (const thread of history.threads) {
    if (thread.taskId !== taskId) continue
    for (const message of thread.messages) {
      for (const part of message.parts) {
        if (part.type === 'tool' && part.callId === callId) return outputFor(part)
      }
    }
  }
  return null
}
