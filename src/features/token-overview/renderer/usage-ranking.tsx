import { memo, useMemo, useState } from 'react'
import { Frame, FrameHeader, FrameTitle, FramePanel } from '@/components/ui/reui/frame'
import { Progress } from '@/components/ui/progress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { compact, format } from '../../usage/renderer/format'
import type { Ranking } from '../../usage/shared/usage'

const sorts = [
  { value: 'tokens', label: '总 Token' },
  { value: 'calls', label: '调用次数' }
] as const

const rowLayout =
  'grid items-center gap-x-4 grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] @min-[50rem]/overview:grid-cols-[minmax(0,1fr)_minmax(8rem,1.1fr)_minmax(17rem,1fr)]'

function UsageRanking({ rows }: { rows: Ranking[] }): React.JSX.Element {
  const [sort, setSort] = useState<'tokens' | 'calls'>(() =>
    localStorage.getItem('overview.modelSort') === 'calls' ? 'calls' : 'tokens'
  )
  const ordered = useMemo(
    () => (sort === 'calls' ? [...rows].sort((a, b) => b.calls - a.calls) : rows),
    [rows, sort]
  )
  const hasTokens = rows.some((row) => row.total > 0)
  return (
    <Frame dense spacing="sm">
      <FrameHeader className="flex-row items-center justify-between">
        <FrameTitle>模型排名</FrameTitle>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">排序</span>
          <Select
            items={sorts}
            value={sort}
            onValueChange={(value) => {
              if (value === null) return
              setSort(value)
              localStorage.setItem('overview.modelSort', value)
            }}
          >
            <SelectTrigger aria-label="模型排序" size="sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end" alignItemWithTrigger={false}>
              {sorts.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </FrameHeader>
      <FramePanel className="px-(--frame-panel-header-px) py-0">
        <div
          aria-hidden="true"
          className={
            rowLayout +
            ' hidden border-b border-border py-2 text-xs text-muted-foreground @min-[50rem]/overview:grid'
          }
        >
          <span>模型</span>
          <span>Token 占比</span>
          <span className="text-right">总 Token</span>
        </div>
        <ul aria-label="模型排名" className="divide-y divide-border">
          {ordered.map((row) => {
            const percent = row.share * 100
            const shareText = percent > 0 && percent < 0.1 ? '<0.1%' : percent.toFixed(1) + '%'
            return (
              <li key={row.name} className={rowLayout + ' gap-y-2 py-3'}>
                <div className="min-w-0">
                  <div className="wrap-anywhere text-sm font-semibold">{row.name}</div>
                  <div className="mt-1 text-xs tabular-nums text-muted-foreground">
                    {format.format(row.calls)} 次调用
                    {row.failedCalls > 0 && (
                      <span className="font-medium text-destructive">
                        {' '}
                        · {format.format(row.failedCalls)} 次失败
                      </span>
                    )}
                  </div>
                </div>
                <div className="col-span-2 row-start-2 flex items-center gap-2 @min-[50rem]/overview:col-span-1 @min-[50rem]/overview:col-start-2 @min-[50rem]/overview:row-start-1">
                  <span className="text-xs text-muted-foreground @min-[50rem]/overview:hidden">
                    Token 占比
                  </span>
                  {hasTokens ? (
                    <>
                      <Progress
                        aria-label={row.name + ' 的 Token 占比'}
                        value={percent}
                        className="min-w-0 flex-1 [&_[data-slot=progress-indicator]]:bg-(--ac-output-fill)"
                      />
                      <span
                        className="w-[6ch] shrink-0 text-right text-sm font-medium tabular-nums"
                        aria-hidden="true"
                      >
                        {shareText}
                      </span>
                    </>
                  ) : (
                    <span className="text-xs text-muted-foreground">无 Token</span>
                  )}
                </div>
                <div className="col-start-2 row-start-1 text-right tabular-nums @min-[50rem]/overview:col-start-3">
                  <strong className="wrap-anywhere text-base font-semibold">
                    {format.format(row.total)}
                  </strong>
                  <span className="ms-1 text-xs text-muted-foreground @min-[50rem]/overview:sr-only">
                    Token
                  </span>
                  <div className="mt-1 grid grid-cols-3 gap-x-2 text-xs text-muted-foreground">
                    <span title={format.format(row.input)}>
                      输入 <span className="whitespace-nowrap">{compact.format(row.input)}</span>
                    </span>
                    <span title={format.format(row.output)}>
                      输出 <span className="whitespace-nowrap">{compact.format(row.output)}</span>
                    </span>
                    <span title={format.format(row.read)}>
                      缓存读取 <span className="whitespace-nowrap">{compact.format(row.read)}</span>
                    </span>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      </FramePanel>
    </Frame>
  )
}

export default memo(UsageRanking)
