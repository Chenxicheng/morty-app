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
  const deferred =
    full.length > 1200 || Array.from(full).length > 600 || full.split('\n', 7).length > 6
  const { command, ...parameters } = state.input
  const shell = /^(bash|shell)$/i.test(call.tool) && typeof command === 'string'
  const input = JSON.stringify(shell ? parameters : state.input, null, 2)
  const { filePath, path, query, pattern, url, description } = state.input
  const summary = [filePath, path, query, pattern, url, description].find(
    (value): value is string => typeof value === 'string' && !!value.trim()
  )
  return {
    type: 'tool',
    callId: call.callId,
    name,
    skill,
    summary: shell ? undefined : summary?.slice(0, 160),
    command: shell ? command : undefined,
    exitCode: state.metadata?.exitCode ?? state.metadata?.display?.exitCode,
    status: state.status,
    input: input === '{}' ? '' : input,
    output: deferred ? '' : full,
    outputVersion: deferred ? createHash('sha256').update(full).digest('hex') : undefined,
    patch: state.metadata?.display?.result?.patch
  }
}
