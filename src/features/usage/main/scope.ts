import type { SourceSession, Step } from '../../../providers/aipro/provider'
import {
  addCounts,
  emptyCounts,
  type Counts,
  type Period,
  type Ranking,
  type UsageSummary
} from '../shared/usage'

const calendar = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
})
export const localDay = (time: number): string => calendar.format(time)
type Entry = {
  day: string
  hour: number
  model: string
  created: number
  last: number
  counts: Counts
}
export type SelectedSession = { source: SourceSession; entries: Entry[]; totals: Counts }
export type Scope = Pick<
  UsageSummary,
  | 'today'
  | 'start'
  | 'readExceedsInput'
  | 'canEstimateUncached'
  | 'excludingCache'
  | 'hasEarlierUsage'
> & {
  period: Period
  selected: SelectedSession[]
}

function countsFor(step: Step): Counts {
  const { input, output, reasoning, read, write } = step
  const ended = !!step.finish || step.completed != null
  return {
    input,
    output,
    reasoning,
    read,
    write,
    replies: Number(!!(input || output || reasoning || read || write)),
    calls: Number(ended),
    failedCalls: Number(ended && (step.finish === 'error' || step.error))
  }
}

export function selectUsage(
  sessions: SourceSession[],
  today: string,
  period: Period,
  excludeCache: boolean
): Scope {
  const days = period === '今天' ? 1 : period === '近 7 天' ? 7 : 30
  let start =
    period === '全部'
      ? today
      : new Date(Date.parse(today) - (days - 1) * 86400000).toISOString().slice(0, 10)
  const selected: SelectedSession[] = []
  let readExceedsInput = false
  let hasWrites = false
  let hasEarlierUsage = false
  for (const source of sessions) {
    const entries: Entry[] = []
    for (const step of source.steps) {
      const counts = countsFor(step)
      if (!counts.replies && !counts.calls) continue
      const day = localDay(step.created)
      if (day > today) continue
      if (day < start) {
        if (period === '全部') start = day
        else {
          hasEarlierUsage = true
          continue
        }
      }
      readExceedsInput ||= step.read > step.input
      hasWrites ||= step.write > 0
      entries.push({
        day,
        hour: new Date(step.created).getHours(),
        model: step.model,
        created: step.created,
        last: Math.max(step.created, step.completed ?? 0),
        counts
      })
    }
    if (entries.length) selected.push({ source, entries, totals: emptyCounts() })
  }
  const canEstimateUncached = !readExceedsInput && !hasWrites
  const excludingCache = excludeCache && canEstimateUncached
  for (const { entries, totals } of selected)
    for (const { counts } of entries) {
      if (excludingCache) counts.input -= counts.read
      addCounts(totals, counts)
    }
  return {
    start,
    today,
    period,
    readExceedsInput,
    canEstimateUncached,
    excludingCache,
    hasEarlierUsage,
    selected
  }
}

export function summarize(scope: Scope, matched: SelectedSession[]): UsageSummary {
  const totals = emptyCounts()
  for (const item of matched) addCounts(totals, item.totals)
  const { start, today, hasEarlierUsage, canEstimateUncached, readExceedsInput, excludingCache } =
    scope
  return {
    start,
    today,
    hasEarlierUsage,
    canEstimateUncached,
    readExceedsInput,
    excludingCache,
    totals,
    sessions: matched.length,
    recordedInput: totals.input + (excludingCache ? totals.read : 0),
    total: totals.input + totals.output
  }
}

export function addModelUsage(models: Map<string, Counts>, entry: Entry): void {
  const counts = models.get(entry.model) ?? emptyCounts()
  addCounts(counts, entry.counts)
  models.set(entry.model, counts)
}

export function rankModels(models: Map<string, Counts>, total: number): Ranking[] {
  return [...models]
    .map(([name, { input, output, read, calls, failedCalls }]) => ({
      name,
      input,
      output,
      read,
      calls,
      failedCalls,
      total: input + output,
      share: total ? (input + output) / total : 0
    }))
    .sort((a, b) => b.total - a.total || b.calls - a.calls || a.name.localeCompare(b.name))
}
