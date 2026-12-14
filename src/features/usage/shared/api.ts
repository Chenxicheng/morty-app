import type { SessionDetail } from '../../sessions/shared/detail'
import type { SessionQuery, SessionReport } from '../../sessions/shared/sessions'
import type { Filters, OverviewReport } from './usage'

export const channels = {
  detail: 'usage:detail',
  output: 'usage:output',
  refresh: 'usage:refresh',
  overview: 'usage:overview',
  sessions: 'usage:sessions'
} as const
export type RefreshResult =
  | { ok: true; revision: number; today: string }
  | { ok: false; issue: 'missing' | 'invalid' | 'read' }
export type DetailResult =
  { status: 'ok'; detail: SessionDetail } | { status: 'missing' | 'unchanged' | 'error' }
export type UsageApi = {
  detail: (query: { id: string; excludeCache: boolean; previous?: string }) => Promise<DetailResult>
  output: (query: {
    id: string
    callId: string
    taskId?: string
    revision: string
  }) => Promise<string | null>
  refresh: () => Promise<RefreshResult>
  overview: (filters: Filters) => Promise<OverviewReport>
  sessions: (filters: Filters, query: SessionQuery) => Promise<SessionReport>
}
