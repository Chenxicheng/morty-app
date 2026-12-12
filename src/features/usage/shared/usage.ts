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

export type Filters = { period: Period; excludeCache: boolean }
export type UsageSummary = {
  start: string
  today: string
  hasEarlierUsage: boolean
  total: number
  totals: Counts
  recordedInput: number
  canEstimateUncached: boolean
  readExceedsInput: boolean
  excludingCache: boolean
  sessions: number
}
export type Ranking = Pick<Counts, 'input' | 'output' | 'read' | 'calls' | 'failedCalls'> & {
  name: string
  total: number
  share: number
}
export type Bucket = Counts & { label: string }
export type OverviewReport = UsageSummary & {
  bucketDays: number
  buckets: Bucket[]
  model: Ranking[]
}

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
