import { UsageSummary } from './usage-summary'
import { lazy, memo, Suspense, useCallback, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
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
  { value: 0, label: '关闭' },
  { value: 5, label: '5 秒' },
  { value: 10, label: '10 秒' },
  { value: 30, label: '30 秒' },
  { value: 60, label: '1 分钟' },
  { value: 300, label: '5 分钟' },
  { value: 900, label: '15 分钟' },
  { value: 1800, label: '30 分钟' }
]

export default function OverviewPage({ visible }: { visible: boolean }): React.JSX.Element {
  const [period, setPeriod] = useState<Period>(
    () => periods.find((p) => p === localStorage.getItem('overview.period')) ?? '近 30 天'
  )
  const [seconds, setSeconds] = useState<number>(
    () =>
      intervals.find((i) => String(i.value) === localStorage.getItem('overview.seconds'))?.value ??
      5
  )
  const [excludeCache, setExcludeCache] = useState(
    () => localStorage.getItem('overview.excludeCache') === 'true'
  )
  const selectCacheMode = useCallback((exclude: boolean) => {
    setExcludeCache(exclude)
    localStorage.setItem('overview.excludeCache', String(exclude))
  }, [])
  const { snapshot, error, checked, busy, refresh } = useUsage(seconds, visible)
  const today = localDay.format(checked)
  const report = useMemo(
    () => snapshot && makeReport(snapshot.groups, today, period, excludeCache),
    [snapshot, today, period, excludeCache]
  )
  const isEmpty = report?.totals.replies === 0 && report.totals.calls === 0
  const hasEarlierUsage =
    isEmpty && period !== '全部' && snapshot?.groups.some((g) => g.day < report.start)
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
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span id="refresh-interval-label">自动刷新</span>
            <Select
              items={intervals}
              value={seconds}
              onValueChange={(s) => {
                if (s === null) return
                setSeconds(s)
                localStorage.setItem('overview.seconds', String(s))
              }}
            >
              <SelectTrigger size="sm" aria-labelledby="refresh-interval-label">
                <SelectValue />
              </SelectTrigger>
              <SelectContent alignItemWithTrigger={false}>
                {intervals.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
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
        (isEmpty ? (
          <Card>
            <CardHeader>
              <CardTitle>{hasEarlierUsage ? period + '没有用量记录' : '还没有用量记录'}</CardTitle>
              <CardDescription>
                {hasEarlierUsage
                  ? '其他时段有记录，可以查看全部用量。'
                  : '在 Aipro 完成一次模型调用后，刷新即可查看。'}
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
            <Summary report={report} onSelectCacheMode={selectCacheMode} />
            {report.totals.replies > 0 && (
              <Trend excludingCache={report.excludingCache} buckets={report.buckets} />
            )}
            <Suspense fallback={<RankingSkeleton />}>
              <Ranking rows={report.model} />
            </Suspense>
          </>
        ))}
    </div>
  )
}
