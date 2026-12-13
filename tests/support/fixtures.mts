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
  for (let step = 0; step < steps; step++) {
    records.push(message(id, step, created + step * 60000))
  }
  if (index === 1) {
    const taskId = 'research'
    const fileId = 'child'
    const folder = join(logs, id, 'agents', createHash('sha256').update(taskId).digest('hex'))
    await mkdir(folder, { recursive: true })
    records.push(JSON.stringify({ type: 'agent-history.link', seq: steps + 1, taskId, fileId }))
    const child = [
      JSON.stringify({ ...header, taskId, fileId }),
      message(id, 0, midnight + 3000, taskId)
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
  const root = join(home, '.config', 'aipro')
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
