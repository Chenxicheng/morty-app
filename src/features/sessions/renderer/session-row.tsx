import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { ChevronDown } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { compact, format, durationLabel } from '../../usage/renderer/format'
import type { SessionRow } from '../shared/sessions'

const stamp = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
})
const exact = new Intl.DateTimeFormat('zh-CN', {
  dateStyle: 'medium',
  timeStyle: 'medium',
  hourCycle: 'h23'
})

export function SessionItem({
  row,
  entry,
  open,
  onOpenSession,
  onOpenChange
}: {
  entry: React.RefObject<HTMLButtonElement | null>
  row: SessionRow
  onOpenSession: (id: string) => void
  open: boolean
  onOpenChange: (next: boolean) => void
}): React.JSX.Element {
  const { counts, detail } = row
  return (
    <li>
      <Collapsible open={open} onOpenChange={onOpenChange}>
        <CollapsibleTrigger className="group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 text-left transition-colors hover:bg-muted/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-expanded:bg-muted/70 motion-reduce:transition-none @min-[41rem]/sessions:grid-cols-[minmax(0,1fr)_auto_auto]">
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{row.title}</span>
            <span className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
              <span className="max-w-full truncate">{row.project ?? '项目未知'}</span>
              <span aria-hidden="true">·</span>
              <span className="max-w-full truncate">
                {row.model}
                {row.modelCount > 1 ? ' +' + (row.modelCount - 1) : ''}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                创建时间 {stamp.format(row.created)}
                {row.estimated ? '（估算）' : ''}
              </span>
            </span>
          </span>
          <span className="col-start-1 row-start-2 min-w-0 tabular-nums @min-[41rem]/sessions:col-start-2 @min-[41rem]/sessions:row-start-1 @min-[41rem]/sessions:text-right">
            <span className="block text-base font-semibold" title={format.format(row.total)}>
              {compact.format(row.total)}
              <span className="sr-only"> Token</span>
            </span>
            <span className="mt-1 flex flex-wrap gap-x-1.5 text-xs text-muted-foreground @min-[41rem]/sessions:justify-end">
              <span title={format.format(counts.input)}>输入 {compact.format(counts.input)}</span>
              <span aria-hidden="true">·</span>
              <span title={format.format(counts.output)}>输出 {compact.format(counts.output)}</span>
              <span aria-hidden="true">·</span>
              <span title={format.format(counts.read)}>缓存读取 {compact.format(counts.read)}</span>
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="col-start-2 row-span-2 row-start-1 size-4 -rotate-90 text-muted-foreground group-aria-expanded:rotate-0 motion-safe:transition-transform @min-[41rem]/sessions:col-start-3 @min-[41rem]/sessions:row-span-1"
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="px-4 py-3 text-xs">
          <div className="mb-2 flex items-start justify-between gap-3">
            <h3 className="min-w-0 text-sm font-medium wrap-anywhere">{row.title}</h3>
            <Button
              variant="outline"
              size="sm"
              ref={open ? entry : undefined}
              onClick={() => onOpenSession(row.id)}
            >
              会话详情
            </Button>
          </div>
          {detail ? (
            <div className="space-y-2 wrap-anywhere">
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
                <span>会话 ID {row.id}</span>
                <span>项目 {detail.directory ?? '未知'}</span>
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1 tabular-nums">
                <span>首个步骤 {exact.format(detail.first)}</span>
                <span>最近活动 {exact.format(detail.last)}</span>
                <span>活跃时长（估算） {durationLabel(detail.activeMs)}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right whitespace-nowrap tabular-nums">
                  <caption className="sr-only">各模型用量</caption>
                  <thead className="text-muted-foreground">
                    <tr>
                      {['模型', '输入', '输出', '缓存读取', '总 Token', '调用', '失败'].map(
                        (label) => (
                          <th
                            key={label}
                            className="py-1.5 ps-4 font-medium first:ps-0 first:text-left"
                          >
                            {label}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {detail.models.map((m) => (
                      <tr key={m.name} className="border-t">
                        <th scope="row" className="py-1.5 text-left font-medium">
                          {m.name}
                        </th>
                        {[m.input, m.output, m.read, m.total, m.calls].map((n, i) => (
                          <td key={i} className="ps-4">
                            {format.format(n)}
                          </td>
                        ))}
                        <td className={m.failedCalls ? 'ps-4 text-destructive' : 'ps-4'}>
                          {format.format(m.failedCalls)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div
              role="status"
              aria-label="正在读取统计明细"
              className="space-y-2 [&_*]:motion-reduce:animate-none"
            >
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-3 w-4/5" />
              <Skeleton className="h-14" />
            </div>
          )}
        </CollapsibleContent>
      </Collapsible>
    </li>
  )
}
