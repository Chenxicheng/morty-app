import { addCounts, emptyCounts, type Counts, type Period, type UsageGroup } from '../shared/usage'

export const format = new Intl.NumberFormat('zh-CN')
export const compact = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumSignificantDigits: 3
})
export const localDay = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
})
export type Ranking = Pick<Counts, 'input' | 'output' | 'read' | 'calls' | 'failedCalls'> & {
  name: string
  total: number
  share: number
}
export type Bucket = Counts & { label: string }

export function makeReport(
  groups: UsageGroup[],
  today: string,
  period: Period,
  excludeCache = false
): {
  start: string
  total: number
  totals: Counts
  recordedInput: number
  canEstimateUncached: boolean
  excludingCache: boolean
  sessions: number
  buckets: Bucket[]
  model: Ranking[]
} {
  const end = Date.parse(today)
  const dayMs = 86400000
  const first = groups.reduce((min, g) => (g.day < min ? g.day : min), today)
  const days =
    period === '今天'
      ? 1
      : period === '近 7 天'
        ? 7
        : period === '近 30 天'
          ? 30
          : Math.round((end - Date.parse(first)) / dayMs) + 1
  const start = end - (days - 1) * dayMs
  const hourly = period === '今天'
  const span = days > 730 ? Math.ceil(days / 100) : days > 60 ? 7 : 1
  const buckets: Bucket[] = Array.from({ length: hourly ? 24 : Math.ceil(days / span) }, (_, i) => {
    const date = (ms: number): string => new Date(ms).toISOString().slice(0, 10)
    const from = start + i * span * dayMs
    const label = hourly
      ? String(i).padStart(2, '0') + ':00'
      : span === 1
        ? date(from)
        : date(from) + ' – ' + date(Math.min(end, from + (span - 1) * dayMs))
    return { ...emptyCounts(), label }
  })
  const totals = emptyCounts()
  const sessions = new Set<number>()
  const models = new Map<string, Counts>()
  const startDay = new Date(start).toISOString().slice(0, 10)
  const selected = groups.filter((g) => g.day >= startDay && g.day <= today)
  const canEstimateUncached = selected.every((g) => g.canEstimateUncached)
  const excludingCache = excludeCache && canEstimateUncached
  for (const group of selected) {
    const time = Date.parse(group.day)
    const g = excludingCache ? { ...group, input: group.input - group.read } : group
    addCounts(totals, g)
    addCounts(buckets[hourly ? g.hour : Math.floor((time - start) / dayMs / span)], g)
    if (g.replies > 0) sessions.add(g.session)
    const counts = models.get(g.model) ?? emptyCounts()
    addCounts(counts, g)
    models.set(g.model, counts)
  }
  const total = totals.input + totals.output
  const model = [...models]
    .map(([name, v]) => ({
      name,
      input: v.input,
      output: v.output,
      total: v.input + v.output,
      share: total ? (v.input + v.output) / total : 0,
      calls: v.calls,
      failedCalls: v.failedCalls,
      read: v.read
    }))
    .sort((a, b) => b.total - a.total || b.calls - a.calls || a.name.localeCompare(b.name))
  return {
    start: startDay,
    recordedInput: totals.input + (excludingCache ? totals.read : 0),
    excludingCache,
    canEstimateUncached,
    total,
    totals,
    sessions: sessions.size,
    buckets,
    model
  }
}
