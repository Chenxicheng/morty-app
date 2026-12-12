import { Frame, FramePanel } from '@/components/ui/reui/frame'
import { TokenMode } from '@/components/business/token-mode'
import { compact, format } from '../../usage/renderer/format'
import type { OverviewReport } from '../../usage/shared/usage'

export function UsageSummary({
  report,
  onSelectCacheMode
}: {
  report: OverviewReport
  onSelectCacheMode: (exclude: boolean) => void
}): React.JSX.Element {
  const { totals, recordedInput, canEstimateUncached, excludingCache } = report
  const cacheShare =
    recordedInput > 0 ? ((totals.read / recordedInput) * 100).toFixed(2) + '%' : '—'

  const cards = [
    {
      label: '总 Token',
      value: report.total,
      control: (
        <TokenMode
          canEstimateUncached={canEstimateUncached}
          excludingCache={excludingCache}
          onSelectCacheMode={onSelectCacheMode}
        />
      ),
      detail: (
        <>
          <span>输入 {compact.format(totals.input)}</span>
          <span aria-hidden="true">·</span>
          <span>输出 {compact.format(totals.output)}</span>
          {totals.write > 0 && <span>有缓存写入，无法估算扣除缓存后的用量。</span>}
        </>
      )
    },
    {
      label: '缓存读取',
      value: totals.read,
      detail: (
        <>
          <span>缓存读取占比 {cacheShare}</span>
          {report.readExceedsInput && (
            <span className="font-medium">
              部分记录的缓存读取量超过输入，无法估算，请核对统计口径。
            </span>
          )}
        </>
      )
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
