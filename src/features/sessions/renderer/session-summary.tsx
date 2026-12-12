import { Frame, FramePanel } from '@/components/ui/reui/frame'
import { TokenMode } from '@/components/business/token-mode'
import { compact, format, durationLabel } from '../../usage/renderer/format'
import type { SessionReport } from '../shared/sessions'

export function SessionSummary({
  report,
  onSelectCacheMode
}: {
  report: SessionReport
  onSelectCacheMode: (exclude: boolean) => void
}): React.JSX.Element {
  const { totals, recordedInput, canEstimateUncached, excludingCache } = report
  const share = recordedInput ? ((totals.read / recordedInput) * 100).toFixed(2) + '%' : '—'
  const tiles = [
    {
      label: '会话数',
      value: report.sessions,
      detail:
        report.median === null || report.p90 === null
          ? '中位数 — · P90 —'
          : '中位数 ' + compact.format(report.median) + ' · P90 ' + compact.format(report.p90)
    },
    {
      label: '总 Token',
      value: report.total,
      short: true,
      control: (
        <TokenMode
          canEstimateUncached={canEstimateUncached}
          excludingCache={excludingCache}
          onSelectCacheMode={onSelectCacheMode}
        />
      ),
      detail: '输入 ' + compact.format(totals.input) + ' · 输出 ' + compact.format(totals.output)
    },
    {
      label: '模型调用',
      value: totals.calls,
      detail: (
        <span className={totals.failedCalls ? 'font-medium text-destructive' : undefined}>
          {format.format(totals.failedCalls)} 次失败
        </span>
      )
    },
    { label: '缓存读取', value: totals.read, short: true, detail: '缓存读取占比 ' + share },
    {
      label: '活跃时长（估算）',
      value: durationLabel(report.activeMs),
      detail: report.activeMs === null ? '暂无有效处理区间' : '已合并重叠时段'
    },
    { label: '项目', value: report.projects, detail: '按工作目录统计' }
  ]
  return (
    <section aria-label="会话摘要">
      <Frame dense>
        <FramePanel className="p-0">
          <dl className="grid grid-cols-1 @min-[38rem]/sessions:grid-cols-3">
            {tiles.map(({ label, control, value, detail, short }) => (
              <div
                key={label}
                className="flex min-w-0 flex-col border-border px-4 py-3 not-first:border-t @min-[38rem]/sessions:nth-[-n+3]:border-t-0 @min-[38rem]/sessions:nth-[3n+2]:border-s @min-[38rem]/sessions:nth-[3n+3]:border-s"
              >
                <dt className="mt-1 text-sm font-medium">{control ?? label}</dt>
                <dd
                  className="order-first wrap-anywhere text-2xl font-bold tracking-tight tabular-nums"
                  title={typeof value === 'number' ? format.format(value) : undefined}
                >
                  {typeof value === 'number' ? (short ? compact : format).format(value) : value}
                </dd>
                <dd className="mt-1 text-xs tabular-nums text-muted-foreground">{detail}</dd>
              </div>
            ))}
          </dl>
        </FramePanel>
      </Frame>
      {!canEstimateUncached && (
        <p className="mt-2 text-xs text-muted-foreground">
          {report.readExceedsInput
            ? '所选时段内有缓存读取量超过输入的记录'
            : '所选时段内有缓存写入'}
          ，仅显示按记录汇总的用量。
        </p>
      )}
    </section>
  )
}
