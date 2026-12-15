import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Frame, FramePanel } from '@/components/ui/reui/frame'
import { Skeleton } from '@/components/ui/skeleton'
import { UsageLayout } from '@/components/business/usage-layout'
import { useReport, useUsage } from '../../usage/renderer/use-usage'
import type { Filters } from '../../usage/shared/usage'
import type { SessionKey, SessionCursor } from '../shared/sessions'
import { SessionSummary } from './session-summary'
import { SessionItem } from './session-row'

function keyOf({ id, created }: SessionKey): SessionKey {
  return { id, created }
}

export default function SessionsPage({
  visible,
  reading,
  onOpenSession
}: {
  visible: boolean
  reading: boolean
  onOpenSession: (id: string) => void
}): React.JSX.Element {
  const {
    filters: { period },
    selectCacheMode
  } = useUsage()
  const [search, setSearch] = useState('')
  const [previousPeriod, setPreviousPeriod] = useState(period)
  const [expanded, setExpanded] = useState<string>()
  const [position, setPosition] = useState<{ cursor?: SessionCursor }>({})
  const scroller = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLElement>(null)
  const anchor = useRef<{ first?: SessionKey; olderPage: boolean; since: number } | undefined>(
    undefined
  )
  const turn = useRef(false)
  const entry = useRef<HTMLButtonElement>(null)
  const wasReading = useRef(false)
  useLayoutEffect(() => {
    if (wasReading.current && !reading)
      (entry.current ?? list.current)?.focus({ preventScroll: true })
    wasReading.current = reading
  }, [reading])
  if (previousPeriod !== period) {
    setPreviousPeriod(period)
    setExpanded(undefined)
    setPosition({})
  }
  useLayoutEffect(() => {
    anchor.current = undefined
    turn.current = false
    scroller.current?.scrollTo(0, 0)
  }, [period])
  const query = useCallback(
    (filters: Filters) => {
      const current = anchor.current
      const keep = current?.first && (current.olderPage || (scroller.current?.scrollTop ?? 0) > 0)
      const cursor: SessionCursor | undefined = current
        ? keep && current.first
          ? { direction: 'stay', key: current.first, since: current.since }
          : undefined
        : position.cursor
      return window.usage.sessions(filters, { search, expanded, cursor })
    },
    [search, expanded, position]
  )
  const { report, retryQuery } = useReport(visible && !reading, query)
  useLayoutEffect(() => {
    if (!report) return
    const first = report.rows[0]
    anchor.current = {
      first: first ? keyOf(first) : undefined,
      olderPage: report.newerCount > 0,
      since: report.hasUpdates ? (anchor.current?.since ?? report.revision) : report.revision
    }
    if (turn.current) {
      turn.current = false
      if (report.newerCount) list.current?.scrollIntoView({ block: 'start' })
      else scroller.current?.scrollTo(0, 0)
      list.current?.focus({ preventScroll: true })
    }
  }, [report])

  function reset(value: string): void {
    anchor.current = undefined
    setPosition({})
    setExpanded(undefined)
    setSearch(value)
    scroller.current?.scrollTo(0, 0)
  }
  function page(direction: 'newer' | 'older', row: SessionKey): void {
    if (!report) return
    turn.current = true
    anchor.current = undefined
    setPosition({ cursor: { direction, key: keyOf(row) } })
    setExpanded(undefined)
  }
  const hasUpdates = report?.hasUpdates
  const showList = report && (report.sessions > 0 || search.length > 0)
  return (
    <div ref={scroller} className="h-full overflow-auto">
      {(visible || reading) && (
        <UsageLayout
          className="usage-sessions @container/sessions"
          report={report}
          retryQuery={retryQuery}
          skeleton={
            <div role="status" aria-label="正在读取会话" className="grid gap-4">
              <Skeleton className="h-48" />
              <Skeleton className="h-72" />
            </div>
          }
        >
          {showList && (
            <>
              <SessionSummary report={report} onSelectCacheMode={selectCacheMode} />
              <section
                aria-label="会话列表"
                ref={list}
                tabIndex={-1}
                className="scroll-mt-3 space-y-2 outline-none"
              >
                <header className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">会话列表</h2>
                  <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
                    {hasUpdates && (
                      <Button variant="outline" size="sm" onClick={() => reset(search)}>
                        查看最新
                      </Button>
                    )}
                    <span aria-live="polite" className="text-xs tabular-nums text-muted-foreground">
                      {search.trim() ? '匹配 ' : '共 '}
                      {report.sessions} 个会话
                    </span>
                    <Input
                      type="search"
                      value={search}
                      maxLength={256}
                      onChange={(e) => reset(e.target.value)}
                      className="w-56 max-w-full bg-card"
                      aria-label="搜索会话"
                      placeholder="搜索会话"
                    />
                  </div>
                </header>
                {report.metadataIssues > 0 && (
                  <p role="status" className="text-xs text-muted-foreground">
                    部分会话元数据无法读取，标题、创建时间与项目统计可能不完整。请检查 AiPro
                    会话元数据后刷新。
                  </p>
                )}
                <Frame dense>
                  <FramePanel className="p-0">
                    {report.rows.length ? (
                      <ul className="divide-y divide-border">
                        {report.rows.map((row) => (
                          <SessionItem
                            row={row}
                            entry={entry}
                            onOpenSession={onOpenSession}
                            key={row.id}
                            open={expanded === row.id}
                            onOpenChange={(open) => setExpanded(open ? row.id : undefined)}
                          />
                        ))}
                      </ul>
                    ) : (
                      <div className="flex flex-wrap items-center justify-center gap-3 p-6 text-sm">
                        没有匹配的会话
                        <Button variant="outline" size="sm" onClick={() => reset('')}>
                          清除搜索
                        </Button>
                      </div>
                    )}
                  </FramePanel>
                </Frame>
                {report.rows.length > 0 && (
                  <nav aria-label="会话翻页" className="flex justify-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={report.newerCount === 0}
                      onClick={() => page('newer', report.rows[0])}
                    >
                      较新
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!report.hasOlder}
                      onClick={() => page('older', report.rows[report.rows.length - 1])}
                    >
                      较早
                    </Button>
                  </nav>
                )}
              </section>
            </>
          )}
        </UsageLayout>
      )}
    </div>
  )
}
