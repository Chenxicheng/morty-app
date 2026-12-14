import { createHash } from 'node:crypto'
import type { Thread } from '../../../providers/aipro/history'
import type { ToolStep } from '../shared/detail'

type Call = Extract<Thread['messages'][number]['parts'][number], { type: 'tool' }>
export function outputFor(call: Call): string {
  return call.state.error ?? call.state.output ?? ''
}
export function displayTool(call: Call): ToolStep {
  const { state } = call
  const skill = call.tool.toLowerCase() === 'skill'
  const name = skill && typeof state.input.name === 'string' ? state.input.name : call.tool
  const full = outputFor(call)
  const start = Array.from(full.slice(0, 1200)).slice(0, 600).join('')
  const output = start.match(/^(?:[^\n]*\n){5}[^\n]*(?=\n)/)?.[0] ?? start
  const input = JSON.stringify(state.input, null, 2)
  return {
    type: 'tool',
    callId: call.callId,
    name,
    skill,
    status: state.status,
    input: input === '{}' ? '' : input,
    output,
    more: full.length > output.length,
    outputVersion:
      full.length > output.length ? createHash('sha256').update(full).digest('hex') : undefined,
    patch: state.metadata?.display?.result?.patch
  }
}
