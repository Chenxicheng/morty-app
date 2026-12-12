import type { Counts, Ranking, UsageSummary } from '../../usage/shared/usage'

export type SessionKey = { id: string; created: number }
export type SessionCursor = {
  direction: 'older' | 'newer' | 'stay'
  key: SessionKey
  since?: number
}
export type SessionQuery = { search: string; cursor?: SessionCursor; expanded?: string }
export type SessionRow = SessionKey & {
  title: string
  project?: string
  estimated: boolean
  model: string
  modelCount: number
  total: number
  counts: Pick<Counts, 'input' | 'output' | 'read'>
  detail?: {
    activeMs: number | null
    models: Ranking[]
    first: number
    last: number
    directory?: string
  }
}
export type SessionReport = UsageSummary & {
  rows: SessionRow[]
  median: number | null
  p90: number | null
  projects: number
  activeMs: number | null
  newerCount: number
  hasUpdates: boolean
  revision: number
  hasOlder: boolean
  metadataIssues: number
}
