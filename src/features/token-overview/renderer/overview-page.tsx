import { UsageSummary } from './usage-summary'
import { lazy, memo, Suspense, useCallback, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { OverviewSkeleton, RankingSkeleton } from './overview-skeleton'
import { RefreshButton } from './refresh-button'
import { periods, type Period } from '../shared/usage'
import { localDay, makeReport } from './report'
import { useUsage } from './use-usage'

import { UsageTrend } from './usage-trend'

const Ranking = lazy(() => import('./usage-ranking'))
const Summary = memo(UsageSummary)
const Trend = memo(UsageTrend)
const intervals = [
  [0, '关闭'],
  [5, '5 秒'],
  [10, '10 秒'],
  [30, '30 秒'],
  [60, '1 分钟'],
  [300, '5 分钟'],
  [900, '15 分钟'],
  [1800, '30 分钟']
] as const

export default function OverviewPage({ visible }: { visible: boolean }): React.JSX.Element {
  const [period, setPeriod] = useState<Period>(
    () => periods.find((p) => p === localStorage.getItem('overview.period')) ?? '近 30 天'
  )
  const [seconds, setSeconds] = useState<number>(
    () => intervals.find(([s]) => String(s) === localStorage.getItem('overview.seconds'))?.[0] ?? 5
  )
  const [showCache, setShowCache] = useState(true)
  const toggleCache = useCallback(() => setShowCache((v) => !v), [])
  const { snapshot, error, checked, busy, refresh } = useUsage(seconds, visible)
  const today = localDay.format(checked)
  const report = useMemo(
    () => snapshot && makeReport(snapshot.groups, today, period),
    [snapshot, today, period]
  )
  const hasEarlierUsage =
    report?.totals.replies === 0 &&
    period !== '全部' &&
    snapshot?.groups.some((g) => g.day < report.start)
  function selectPeriod(p: Period): void {
    setPeriod(p)
    localStorage.setItem('overview.period', p)
  }
  return (
    <div className="usage-overview mx-auto flex w-full max-w-[96rem] flex-col gap-4 p-4 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ButtonGroup aria-label="时间范围" className="max-w-full flex-wrap">
          {periods.map((p) => (
            <Button
              key={p}
              size="sm"
              variant={p === period ? 'default' : 'outline'}
              aria-pressed={p === period}
              onClick={() => selectPeriod(p)}
            >
              {p}
            </Button>
          ))}
        </ButtonGroup>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs tabular-nums text-muted-foreground">
            {report && report.start + ' — ' + today}
          </span>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            自动刷新
            <NativeSelect
              size="sm"
              value={seconds}
              onChange={(e) => {
                const s = Number(e.target.value)
                setSeconds(s)
                localStorage.setItem('overview.seconds', String(s))
              }}
            >
              {intervals.map(([s, label]) => (
                <NativeSelectOption key={s} value={s}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
          <RefreshButton busy={busy} checked={checked} error={error} refresh={refresh} />
        </div>
      </div>
      {error && (
        <Card role="alert">
          <CardContent className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {error}
              {report && ' 正在显示上次成功读取的数据。'}
            </span>
            <Button variant="outline" size="sm" onClick={refresh} disabled={busy}>
              重试
            </Button>
          </CardContent>
        </Card>
      )}
      {!report && !error && <OverviewSkeleton />}
      {report &&
        (report.totals.replies === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>{hasEarlierUsage ? period + '没有用量记录' : '还没有用量记录'}</CardTitle>
              <CardDescription>
                {hasEarlierUsage
                  ? '其他时段有记录，可以查看全部用量。'
                  : '在 Aipro 完成一次有用量的回复后，刷新即可查看。'}
              </CardDescription>
            </CardHeader>
            {hasEarlierUsage && (
              <CardContent>
                <Button variant="outline" onClick={() => selectPeriod('全部')}>
                  查看全部记录
                </Button>
              </CardContent>
            )}
          </Card>
        ) : (
          <>
            <Summary totals={report.totals} sessions={report.sessions} />
            <Trend buckets={report.buckets} showCache={showCache} onToggle={toggleCache} />
            <Suspense fallback={<RankingSkeleton />}>
              <Ranking rows={report.model} />
            </Suspense>
          </>
        ))}
    </div>
  )
}
