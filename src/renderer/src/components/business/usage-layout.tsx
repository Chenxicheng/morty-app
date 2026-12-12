import type { ReactNode } from 'react'
import {
  intervals,
  useUsage,
  UsageContext,
  useUsageState
} from '../../../../features/usage/renderer/use-usage'
import { periods, type UsageSummary } from '../../../../features/usage/shared/usage'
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

import { RefreshButton } from './refresh-button'

export function UsageState({ children }: { children: ReactNode }): React.JSX.Element {
  const state = useUsageState()
  return <UsageContext value={state}>{children}</UsageContext>
}

export function UsageLayout({
  report,
  retryQuery,
  children,
  skeleton,
  className
}: {
  report?: UsageSummary
  retryQuery?: () => void
  children: ReactNode
  skeleton: ReactNode
  className: string
}): React.JSX.Element {
  const {
    filters: { period },
    seconds,
    busy,
    checked,
    refresh,
    selectPeriod,
    selectSeconds,
    error: readError
  } = useUsage()
  const error = readError || (retryQuery ? '用量查询失败，请重试。' : '')
  const hasEarlierUsage = report?.hasEarlierUsage
  return (
    <div className={className + ' mx-auto flex w-full max-w-[96rem] flex-col gap-4 p-4 lg:p-6'}>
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
            {report && report.start + ' — ' + report.today}
          </span>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span id="refresh-interval-label">自动刷新</span>
            <Select
              items={intervals}
              value={seconds}
              onValueChange={(s) => {
                if (s === null) return
                selectSeconds(s)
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
            <Button
              variant="outline"
              size="sm"
              onClick={readError ? refresh : retryQuery}
              disabled={busy}
            >
              重试
            </Button>
          </CardContent>
        </Card>
      )}

      {!report && !error && skeleton}
      {report &&
        (report.sessions === 0 && !children ? (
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
          children
        ))}
    </div>
  )
}
