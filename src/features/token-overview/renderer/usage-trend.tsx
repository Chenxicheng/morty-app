import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardAction
} from '@/components/ui/card'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig
} from '@/components/ui/chart'
import { compact, format } from '../../usage/renderer/format'
import type { Bucket } from '../../usage/shared/usage'

const series = {
  input: {
    label: '输入',
    color: 'var(--ac-input-fill)',
    swatch: 'size-2.5 rounded-xs bg-(--ac-input-fill)'
  },
  output: {
    label: '输出',
    color: 'var(--ac-output-fill)',
    swatch: 'size-2.5 rounded-xs bg-(--ac-output-fill)'
  }
} satisfies Record<string, ChartConfig[string] & { swatch: string }>

const timeAxis = {
  stroke: 'var(--muted-foreground)',
  dataKey: 'label',
  tickLine: false,
  axisLine: false,
  minTickGap: 22,
  tickMargin: 8
}
const countAxis = {
  stroke: 'var(--muted-foreground)',
  width: 60,
  tickLine: false,
  axisLine: false,
  tickFormatter: (value: number) => compact.format(value)
}
const chartMargin = { top: 8, right: 12, left: 0, bottom: 0 }
const focusStyle =
  'w-full aspect-auto [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-ring'

const usageTooltip = (
  <ChartTooltipContent
    indicator="dot"
    className="min-w-40 gap-2.5"
    labelClassName="grid gap-1 border-b border-border/50 pb-2"
    labelFormatter={(label, payload) => (
      <>
        <span className="text-muted-foreground">{label}</span>
        <span className="flex justify-between gap-3 font-semibold tabular-nums">
          <span>合计</span>
          <span>{format.format(payload.reduce((sum, item) => sum + Number(item.value), 0))}</span>
        </span>
      </>
    )}
  />
)

export function UsageTrend({
  buckets,
  bucketDays,
  showYear,
  excludingCache
}: {
  buckets: Bucket[]
  bucketDays: number
  showYear: boolean
  excludingCache: boolean
}): React.JSX.Element {
  return (
    <Card>
      <CardHeader>
        <CardTitle>用量趋势</CardTitle>
        <CardDescription>
          {excludingCache ? '输入已扣除缓存读取（估算）' : '按会话记录汇总输入与输出'}
          {bucketDays > 1 && ' · 每柱最多 ' + bucketDays + ' 天'}
        </CardDescription>
        <CardAction className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <i className={series.input.swatch} />
            输入
          </span>
          <span className="flex items-center gap-1">
            <i className={series.output.swatch} />
            输出
          </span>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ChartContainer config={series} className={`h-44 ${focusStyle}`}>
          <BarChart
            accessibilityLayer
            data={buckets}
            margin={chartMargin}
            aria-label="用量趋势，左右方向键查看每个时段的用量"
          >
            <CartesianGrid vertical={false} stroke="var(--ac-grid)" />
            <XAxis
              {...timeAxis}
              tickFormatter={(label: string) =>
                label.includes('-') ? label.slice(showYear ? 0 : 5, 10) : label
              }
            />
            <YAxis {...countAxis} />
            <ChartTooltip cursor={false} content={usageTooltip} />
            <Bar
              dataKey="input"
              stackId="usage"
              fill="var(--color-input)"
              radius={[0, 0, 4, 4]}
              maxBarSize={32}
              isAnimationActive={false}
            />
            <Bar
              dataKey="output"
              stackId="usage"
              radius={[4, 4, 0, 0]}
              fill="var(--color-output)"
              maxBarSize={32}
              isAnimationActive={false}
            />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
