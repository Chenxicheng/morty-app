import { Frame, FramePanel } from '@/components/ui/reui/frame'
import { compact, format } from './report'
import type { makeReport } from './report'
import { Button } from '@/components/ui/button'
import { ChevronDown } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem
} from '@/components/ui/dropdown-menu'

export function UsageSummary({
  report,
  onSelectCacheMode
}: {
  report: ReturnType<typeof makeReport>
  onSelectCacheMode: (exclude: boolean) => void
}): React.JSX.Element {
  const { totals, recordedInput, canEstimateUncached, excludingCache } = report
  const fallbackHint = '有缓存写入或读取量超过输入，仅显示会话记录。'

  const cards = [
    {
      label: '总 Token',
      value: report.total,
      control: (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="sm" className="-ms-1 h-auto gap-1 px-1 py-0 text-sm" />
            }
            title="切换总 Token 统计口径"
          >
            {excludingCache
              ? '总 Token · 不含缓存（估算）'
              : canEstimateUncached
                ? '总 Token（含缓存）'
                : '总 Token（按记录）'}
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            <div className="px-2 py-1 text-xs text-muted-foreground">Token 汇总</div>
            <DropdownMenuRadioGroup
              aria-label="总 Token 统计口径"
              value={excludingCache ? 'exclude' : 'recorded'}
              onValueChange={(value) => onSelectCacheMode(value === 'exclude')}
            >
              <DropdownMenuRadioItem closeOnClick value="exclude" disabled={!canEstimateUncached}>
                <span>
                  不含缓存（估算）
                  <small className="block text-xs text-muted-foreground">
                    输入扣除缓存读取，再加输出
                  </small>
                </span>
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem closeOnClick value="recorded">
                <span>
                  {canEstimateUncached ? '含缓存' : '按记录'}
                  <small className="block text-xs text-muted-foreground">
                    会话记录的输入与输出之和
                  </small>
                </span>
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
      detail: (
        <>
          <span>输入 {compact.format(totals.input)}</span>
          <span aria-hidden="true">·</span>
          <span>输出 {compact.format(totals.output)}</span>
          {!excludingCache && canEstimateUncached && totals.read > 0 && (
            <span>其中缓存读取 {compact.format(totals.read)}</span>
          )}
          {!canEstimateUncached && <span>{fallbackHint}</span>}
        </>
      )
    },
    {
      label: '缓存读取',
      value: totals.read,
      detail:
        '缓存读取占比 ' +
        (recordedInput > 0 ? ((totals.read / recordedInput) * 100).toFixed(2) + '%' : '—')
    },
    {
      label: '推理',
      value: totals.reasoning,
      detail: '总量中不另加推理'
    },
    {
      label: '模型调用',
      value: totals.calls,
      formatter: format,
      detail: '按会话记录 · ' + format.format(totals.failedCalls) + ' 次失败'
    }
  ]
  return (
    <section aria-label="用量摘要">
      <Frame dense>
        <FramePanel className="p-0">
          <dl className="grid grid-cols-1 text-foreground @min-[34rem]/overview:grid-cols-2 @min-[52rem]/overview:grid-cols-4">
            {cards.map(({ label, control, value, detail, formatter = compact }) => (
              <div
                key={label}
                className="flex min-w-0 flex-col border-border px-4 py-3 @min-[34rem]/overview:even:border-s @min-[52rem]/overview:not-first:border-s"
              >
                <dt className="mt-1 text-sm font-medium">{control ?? label}</dt>
                <dd
                  className="order-first text-2xl font-bold tracking-tight tabular-nums"
                  title={format.format(value)}
                >
                  {formatter.format(value)}
                </dd>
                <dd className="mt-1 flex flex-wrap gap-x-2 text-xs">{detail}</dd>
              </div>
            ))}
          </dl>
        </FramePanel>
      </Frame>
    </section>
  )
}
