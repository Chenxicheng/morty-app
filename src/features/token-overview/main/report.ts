import {
  addCounts,
  emptyCounts,
  type Bucket,
  type Counts,
  type OverviewReport
} from '../../usage/shared/usage'
import { addModelUsage, rankModels, summarize, type Scope } from '../../usage/main/scope'

export function makeReport(scope: Scope): OverviewReport {
  const { start, today, period, selected } = scope
  const end = Date.parse(today)
  const startMs = Date.parse(start)
  const dayMs = 86400000
  const days = (end - startMs) / dayMs + 1
  const hourly = period === '今天'
  const span = days > 730 ? Math.ceil(days / 100) : days > 60 ? 7 : 1
  const buckets: Bucket[] = Array.from({ length: hourly ? 24 : Math.ceil(days / span) }, (_, i) => {
    const date = (ms: number): string => new Date(ms).toISOString().slice(0, 10)
    const from = startMs + i * span * dayMs
    const label = hourly
      ? String(i).padStart(2, '0') + ':00'
      : span === 1
        ? date(from)
        : date(from) + ' – ' + date(Math.min(end, from + (span - 1) * dayMs))
    return { ...emptyCounts(), label }
  })

  const summary = summarize(scope, selected)
  const models = new Map<string, Counts>()
  for (const { entries } of selected)
    for (const entry of entries) {
      const index = hourly
        ? entry.hour
        : Math.floor((Date.parse(entry.day) - startMs) / dayMs / span)
      addCounts(buckets[index], entry.counts)
      addModelUsage(models, entry)
    }
  return { ...summary, bucketDays: span, buckets, model: rankModels(models, summary.total) }
}
