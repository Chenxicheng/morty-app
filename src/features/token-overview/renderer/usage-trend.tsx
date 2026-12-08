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
import { compact, format, type Bucket } from './report'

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
  tickMargin: 8,
  tickFormatter: (label: string) => (label.includes('-') ? label.slice(5, 10) : label)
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
    labelClassName="border-b border-border/50 pb-2"
    formatter={(value, name) => {
      const item = series[name as keyof typeof series]
      return (
        <div className="flex w-full items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <i aria-hidden="true" className={item.swatch} />
            {item.label}
          </span>
          <span className="font-semibold text-foreground tabular-nums">
            <span aria-hidden="true">{compact.format(Number(value))}</span>
            <span className="sr-only">{format.format(Number(value))}</span>
          </span>
        </div>
      )
    }}
  />
)

export function UsageTrend({
  buckets,
  excludingCache
}: {
  buckets: Bucket[]
  excludingCache: boolean
}): React.JSX.Element {
  return (
    <Card>
      <CardHeader>
        <CardTitle>用量趋势</CardTitle>
        <CardDescription>
          {excludingCache ? '输入已扣除缓存读取（估算）' : '按会话记录汇总输入与输出'}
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
            <XAxis {...timeAxis} />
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
