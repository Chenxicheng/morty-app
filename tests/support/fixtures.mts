import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export const scenarios = ['normal', 'large', 'empty', 'invalid'] as const
export type Scenario = (typeof scenarios)[number]

function message(sessionId: string, step: number, created: number, taskId?: string): string {
  const failed = sessionId === 'demo-002'
  return JSON.stringify({
    type: 'message.put',
    seq: step + 1,
    message: {
      id: (taskId ?? 'main') + '-' + step,
      parentId: 'question-' + step,
      sessionId,
      taskId,
      role: 'assistant',
      agent: taskId ? 'research' : 'main',
      modelId: taskId ? 'demo-reasoner' : 'demo-chat',
      time: { created, completed: created + 15000 },
      tokens: {
        input: failed ? 0 : 10000 + step * 100,
        output: failed ? 0 : 500,
        reasoning: failed ? 0 : 50,
        cache: { read: failed ? 0 : 6000, write: 0 }
      },
      finish: failed ? 'error' : 'stop'
    }
  })
}

async function writeSession(
  logs: string,
  metadata: string,
  index: number,
  steps: number,
  midnight: number
): Promise<void> {
  const id = 'demo-' + String(index).padStart(3, '0')
  const header = { type: 'session', version: 2, sessionId: id }
  const created = midnight + (index === 1 ? -60000 : 36000000 - (index - 2) * 600000)
  const records = [JSON.stringify(header)]
  function question(step: number, time: number, taskId?: string): string {
    return JSON.stringify({
      type: 'message.put',
      message: {
        sessionId: id,
        role: 'user',
        id: 'question-' + step,
        taskId,
        time: { created: time }
      }
    })
  }
  function part(messageId: string, key: string, fields: object): string {
    return JSON.stringify({
      type: 'part.put',
      part: { messageId, sessionId: id, id: key, ...fields }
    })
  }
  for (let step = 0; step < steps; step++) {
    const time = created + step * 60000
    const assistant = 'main-' + step
    records.push(
      question(step, time),
      part('question-' + step, 'input', {
        type: 'text',
        text: step ? '那从概览页切回来呢？' : '检查一下，从会话详情返回时为什么会跳到第一页？'
      }),
      message(id, step, time)
    )
    if (!step) {
      records.push(
        part(assistant, 'thought', {
          type: 'reasoning',
          text: '先核对列表页码和滚动位置，再检查详情返回时是否保留列表实例。',
          time: { start: time, end: time + 2300 }
        }),
        part(assistant, 'shell', {
          type: 'tool',
          tool: 'Bash',
          callId: 'shell',
          state: {
            status: 'error',
            input: { command: 'pnpm test --filter session-navigation', timeout: 30000 },
            error: [
              '检查会话列表的返回位置',
              '期望第 3 页，实际第 1 页',
              ...Array.from(
                { length: 14 },
                (_, i) =>
                  '  ' +
                  (i + 1) +
                  '  ' +
                  'session-navigation.test.ts  /  ' +
                  'return-to-list  '.repeat(9)
              )
            ].join('\n'),
            metadata: { exitCode: 1 }
          }
        }),
        part(assistant, 'review', {
          type: 'tool',
          callId: 'skill',
          tool: 'Skill',
          state: {
            status: 'completed',
            input: { name: 'code-review' },
            output:
              '检查列表组件的状态。\n检查切换菜单。\n检查搜索词。\n检查页码。\n检查时间范围。\n检查展开行。\n检查键盘焦点。'
          }
        }),
        part(assistant, 'lookup', {
          type: 'tool',
          callId: 'lookup',
          tool: 'mcp__docs__search_api',
          state: {
            status: 'completed',
            input: { query: 'pagination' },
            output: '保留页码和滚动位置，返回时恢复列表。'
          }
        }),
        part(assistant, 'read', {
          type: 'tool',
          callId: 'read',
          tool: 'Read',
          state: {
            status: 'completed',
            input: { path: 'sessions-page.tsx' },
            output: '列表在组件重新挂载时会重置页码。'
          }
        }),
        part(assistant, 'edit', {
          type: 'tool',
          callId: 'edit',
          tool: 'Edit',
          state: {
            status: 'completed',
            input: { path: 'session.ts' },
            output: '已更新',
            metadata: {
              display: {
                result: {
                  path: 'session.ts',
                  patch:
                    '--- a/session.ts\n+++ b/session.ts\n@@ -1,2 +1,2 @@\n const state = savedState()\n-return 1\n+return state.page\n'
                }
              }
            }
          }
        })
      )
    }
    if (index !== 2)
      records.push(
        part(assistant, 'answer', {
          type: 'text',
          text: step
            ? '**可以保留。** 切换菜单后，仍然能回到之前阅读的那一轮。'
            : '原因是**列表重新挂载**。进入详情时列表被卸载，返回后页码恢复为默认值。\n\n```ts\nconst page = saved.page ?? 1\nif (page > 1) {\n  restorePage(page, "sessions")\n}\n```\n\n| 操作 | 返回位置 |\n| --- | --- |\n| 关闭子任务 | 原来的提问 |\n| 返回会话 | 原来的展开行 |'
        })
      )
  }
  if (index === 1) {
    const taskId = 'research'
    const fileId = 'child'
    const folder = join(logs, id, 'agents', createHash('sha256').update(taskId).digest('hex'))
    await mkdir(folder, { recursive: true })
    records.push(JSON.stringify({ type: 'agent-history.link', seq: steps + 1, taskId, fileId }))
    records.push(
      part('main-0', 'agent', {
        type: 'tool',
        tool: 'Agent',
        callId: 'dispatch',
        state: { status: 'completed', input: {} }
      }),
      JSON.stringify({
        type: 'agent-run.put',
        run: {
          id: taskId,
          sessionId: id,
          parentCallId: 'dispatch',
          status: 'completed',
          description: '检查分页逻辑'
        }
      })
    )
    const child = [
      JSON.stringify({ ...header, taskId, fileId }),
      question(0, midnight + 2000, taskId),
      part('question-0', 'input', { type: 'text', text: '核对从详情返回后的列表位置。' }),
      message(id, 0, midnight + 3000, taskId),
      part('research-0', 'thought', {
        type: 'reasoning',
        text: '对比返回前后的页码。',
        time: { start: midnight + 3000, end: midnight + 3550 }
      }),
      part('research-0', 'read', {
        type: 'tool',
        tool: 'Read',
        callId: 'child-read',
        state: {
          status: 'completed',
          input: { path: 'sessions-page.tsx' },
          output: '列表页码由当前页面保存。'
        }
      }),
      part('research-0', 'reply', {
        type: 'text',
        text: '已确认列表重新挂载会重置页码。建议保留列表实例和滚动容器。'
      })
    ]
    await writeFile(join(folder, fileId + '.jsonl'), child.join('\n') + '\n')
  }
  const title =
    index === 1
      ? '跨天任务与并行模型'
      : index === 2
        ? '零用量失败'
        : index === 3
          ? '长标题 · ' + '验证会话标题完整展开'.repeat(10)
          : '示例会话 ' + index
  await writeFile(join(logs, id + '.jsonl'), records.join('\n') + '\n')
  await writeFile(
    join(metadata, id + '.json'),
    JSON.stringify({
      id,
      title,
      time: { created },
      directory: '/demo/project-' + (index % 4)
    })
  )
}

export async function seedFixtures(home: string, scenario: Scenario): Promise<void> {
  const root = join(home, '.cache', 'aipro')
  const logs = join(root, 'sessions')
  await mkdir(logs, { recursive: true })
  if (scenario === 'empty') return
  if (scenario === 'invalid') {
    await writeFile(join(logs, 'invalid.jsonl'), '{"type":}\n')
    return
  }
  const metadata = join(root, 'storage', 'session', 'demo')
  await mkdir(metadata, { recursive: true })
  const midnight = new Date().setHours(0, 0, 0, 0)
  const large = scenario === 'large'
  const count = large ? 1000 : 42
  for (let i = 1; i <= count; i++) await writeSession(logs, metadata, i, large ? 20 : 2, midnight)
}
