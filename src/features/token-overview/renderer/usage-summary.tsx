import { Frame, FramePanel } from '@/components/ui/reui/frame'
import { compact, format } from './report'
import type { Counts } from '../shared/usage'

export function UsageSummary({
  totals,
  sessions
}: {
  totals: Counts
  sessions: number
}): React.JSX.Element {
  const cards = [
    {
      label: '总 Token',
      value: totals.input + totals.output,
      color: 'var(--foreground)',
      detail: (
        <>
          <span>
            输入 <span className="text-(--ac-metric-input)">{compact.format(totals.input)}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            输出 <span className="text-(--ac-metric-output)">{compact.format(totals.output)}</span>
          </span>
        </>
      )
    },
    {
      label: '缓存读取',
      value: totals.read,
      color: 'var(--ac-display-cache)',
      detail: (
        <span className="text-(--ac-metric-cache)">缓存写入 {compact.format(totals.write)}</span>
      )
    },
    {
      label: '推理',
      value: totals.reasoning,
      color: 'var(--ac-display-reasoning)',
      detail: '总量中不另加推理'
    },
    {
      label: '有用量的回复',
      value: totals.replies,
      formatter: format,
      color: 'var(--ac-display-replies)',
      detail: sessions + ' 个会话，含子任务'
    }
  ]
  return (
    <section aria-label="用量摘要">
      <Frame dense>
        <FramePanel className="p-0">
          <dl className="grid grid-cols-1 @min-[34rem]/overview:grid-cols-2 @min-[52rem]/overview:grid-cols-4">
            {cards.map(({ label, value, color, detail, formatter = compact }) => (
              <div
                key={label}
                className="flex min-w-0 flex-col border-border px-4 py-3 @min-[34rem]/overview:even:border-s @min-[52rem]/overview:not-first:border-s"
              >
                <dt className="mt-1 text-sm font-medium text-muted-foreground">{label}</dt>
                <dd
                  className="order-first text-2xl font-bold tracking-tight tabular-nums"
                  title={format.format(value)}
                  style={{ color }}
                >
                  {formatter.format(value)}
                </dd>
                <dd className="mt-1 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                  {detail}
                </dd>
              </div>
            ))}
          </dl>
        </FramePanel>
      </Frame>
    </section>
  )
}
