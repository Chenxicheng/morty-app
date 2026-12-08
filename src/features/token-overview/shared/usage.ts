export const usageChannel = 'token-overview:refresh'
export const periods = ['今天', '近 7 天', '近 30 天', '全部'] as const
export type Period = (typeof periods)[number]
export type Counts = {
  input: number
  output: number
  read: number
  write: number
  reasoning: number
  replies: number
  calls: number
  failedCalls: number
}
export type UsageGroup = Counts & {
  canEstimateUncached: boolean
  day: string
  hour: number
  model: string
  agent: string
  session: number
}
export type Snapshot = { revision: number; groups: UsageGroup[] }
export type UsageResult =
  { ok: true; snapshot?: Snapshot } | { ok: false; issue: 'missing' | 'invalid' | 'read' }
export type RefreshUsage = (revision: number) => Promise<UsageResult>
export function emptyCounts(): Counts {
  return {
    input: 0,
    output: 0,
    read: 0,
    write: 0,
    reasoning: 0,
    replies: 0,
    calls: 0,
    failedCalls: 0
  }
}
export function addCounts(to: Counts, from: Counts): void {
  to.input += from.input
  to.output += from.output
  to.read += from.read
  to.write += from.write
  to.reasoning += from.reasoning
  to.calls += from.calls
  to.failedCalls += from.failedCalls
  to.replies += from.replies
}
