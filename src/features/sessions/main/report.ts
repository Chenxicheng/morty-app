import { basename } from 'node:path'
import type { Counts } from '../../usage/shared/usage'
import {
  addModelUsage,
  rankModels,
  summarize,
  type Scope,
  type SelectedSession
} from '../../usage/main/scope'
import type {
  SessionCursor,
  SessionKey,
  SessionQuery,
  SessionReport,
  SessionRow
} from '../shared/sessions'

const pageSize = 20
type Interval = [start: number, end: number]

function duration(intervals: Interval[]): number | null {
  if (!intervals.length) return null
  let until = 0
  let ms = 0
  for (const [start, end] of intervals.sort((a, b) => a[0] - b[0])) {
    ms += Math.max(0, end - Math.max(start, until))
    until = Math.max(until, end)
  }
  return ms
}

function compare(a: SessionKey, b: SessionKey): number {
  return b.created - a.created || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

function bounds(items: SelectedSession[], cursor?: SessionCursor): [number, number] {
  if (!cursor) return [0, pageSize]
  const { key, direction } = cursor
  const at = items.findIndex(
    ({ source }) => compare(source, key) >= (direction === 'older' ? 1 : 0)
  )
  const index = at < 0 ? items.length : at
  if (direction === 'newer' && index > 0) return [Math.max(0, index - pageSize), index]
  const start = index === items.length ? Math.max(0, index - pageSize) : index
  return [start, start + pageSize]
}

function sessionRow(item: SelectedSession, activeMs: number | null, expanded?: string): SessionRow {
  const { source, totals, entries } = item
  const { id, created, estimated, title, directory } = source
  const total = totals.input + totals.output
  const models = new Map<string, Counts>()
  let latest = entries[0]
  let first = latest.created
  let last = latest.last
  for (const entry of entries) {
    first = Math.min(first, entry.created)
    last = Math.max(last, entry.last)
    if (entry.created >= latest.created) latest = entry
    addModelUsage(models, entry)
  }
  return {
    id,
    created,
    estimated,
    title: title ?? id,
    project: directory ? basename(directory) || directory : undefined,
    model: latest.model,
    modelCount: models.size,
    counts: { input: totals.input, output: totals.output, read: totals.read },
    total,
    detail:
      expanded === id
        ? { activeMs, first, last, models: rankModels(models, total), directory }
        : undefined
  }
}

export function sessionsReport(
  scope: Scope,
  query: SessionQuery,
  metadataIssues = 0,
  revision = 1
): SessionReport {
  const term = query.search.trim().toLowerCase()
  const matched = scope.selected.filter(
    ({ source, entries }) =>
      !term ||
      [source.title, source.id, source.directory].some((text) =>
        text?.toLowerCase().includes(term)
      ) ||
      entries.some((entry) => entry.model.toLowerCase().includes(term))
  )
  matched.sort((a, b) => compare(a.source, b.source))
  const [start, end] = bounds(matched, query.cursor)
  const from = new Date(scope.start + 'T00:00:00').getTime()
  const nextDay = new Date(scope.today + 'T00:00:00')
  const until = nextDay.setDate(nextDay.getDate() + 1)
  const projects = new Set<string>()
  const values: number[] = []
  let hasUpdates = false
  const since = query.cursor?.since ?? revision
  const intervals: Interval[] = []
  const rows: SessionRow[] = []
  for (const [index, item] of matched.entries()) {
    const { source, totals } = item
    if (index < start && source.addedRevision > since) hasUpdates = true
    if (source.directory) projects.add(source.directory)
    values.push(totals.input + totals.output)
    const own: Interval[] = []
    for (const { created, completed } of source.steps) {
      if (
        completed == null ||
        completed < created ||
        created >= until ||
        (created < from && completed <= from)
      )
        continue
      const interval: Interval = [Math.max(created, from), Math.min(completed, until)]
      own.push(interval)
      intervals.push(interval)
    }
    if (index >= start && index < end) rows.push(sessionRow(item, duration(own), query.expanded))
  }
  values.sort((a, b) => a - b)
  const rank = (p: number): number | null => values[Math.ceil(p * values.length) - 1] ?? null
  return {
    ...summarize(scope, matched),
    median: rank(0.5),
    p90: rank(0.9),
    projects: projects.size,
    activeMs: duration(intervals),
    rows,
    newerCount: start,
    hasUpdates,
    revision,
    hasOlder: end < matched.length,
    metadataIssues
  }
}
