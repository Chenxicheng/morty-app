import type { SessionQuery, SessionReport } from '../../sessions/shared/sessions'
import type { Filters, OverviewReport } from './usage'

export const channels = {
  refresh: 'usage:refresh',
  overview: 'usage:overview',
  sessions: 'usage:sessions'
} as const
export type RefreshResult =
  | { ok: true; revision: number; today: string }
  | { ok: false; issue: 'missing' | 'invalid' | 'read' }
export type UsageApi = {
  refresh: () => Promise<RefreshResult>
  overview: (filters: Filters) => Promise<OverviewReport>
  sessions: (filters: Filters, query: SessionQuery) => Promise<SessionReport>
}
