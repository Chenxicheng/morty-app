export type TaskSummary = {
  id: string
  title: string
  status: string
  model?: string
  total: number | null
}
export type Turn = {
  id: string
  question: string
  time: number
  model?: string
  total: number | null
  answer: string
  steps: DetailStep[]
  tasks: TaskSummary[]
  issue?: string
}
export type SessionDetail = {
  revision: string
  cacheFallback: boolean
  excludingCache: boolean
  turns: Turn[]
  tasks: { id: string; turns: Turn[] }[]
  unassigned: TaskSummary[]
}
export type ToolStep = {
  type: 'tool'
  callId: string
  name: string
  skill: boolean
  input: string
  output: string
  more: boolean
  outputVersion?: string
  status: string
  patch?: string
}
export type DetailStep = ToolStep | { type: 'progress'; text: string }
