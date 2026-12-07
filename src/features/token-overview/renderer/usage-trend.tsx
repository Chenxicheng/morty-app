import {
  Bar,
  Curve,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  type BarShapeProps,
  type CurveProps,
  type DotItemDotProps
} from 'recharts'
import { Button } from '@/components/ui/button'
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
    text: 'var(--ac-metric-input)',
    swatch: 'size-2 rounded-xs border border-(--ac-input-edge) bg-(--ac-input-fill)'
  },
  output: {
    label: '输出',
    color: 'var(--ac-output-fill)',
    text: 'var(--ac-metric-output)',
    swatch: 'size-2 rounded-xs bg-(--ac-output-fill)'
  },
  read: {
    label: '缓存读取',
    color: 'var(--ac-cache)',
    text: 'var(--ac-metric-cache)',
    swatch: 'w-3 border-t-2 border-dashed border-(--ac-cache)'
  }
} satisfies Record<string, ChartConfig[string] & { text: string; swatch: string }>

function InputBar({ x, y, width, height, fill }: BarShapeProps): React.JSX.Element | null {
  if (height <= 0 || width <= 0) return null
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} fill={fill} />
      {height >= 2 && width >= 1 && (
        <path
          d={`M${x + 0.5},${y + height} V${y + 0.5} h${width - 1} V${y + height}`}
          fill="none"
          stroke="var(--ac-input-edge)"
        />
      )}
    </g>
  )
}

function CacheCurve(props: CurveProps): React.JSX.Element {
  return (
    <g>
      <Curve
        {...props}
        className="cache-halo"
        pathRef={undefined}
        stroke="var(--card)"
        strokeWidth={4.8}
      />
      <Curve {...props} />
    </g>
  )
}

function CachePoint({ cx, cy, value, index }: DotItemDotProps): React.JSX.Element | null {
  if (!value || cx == null || cy == null) return null
  return (
    <path
      key={index}
      d={`M${cx},${cy - 3} l3,3 -3,3 -3,-3 Z`}
      fill="var(--ac-cache)"
      stroke="var(--card)"
    />
  )
}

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
          <span className="font-semibold tabular-nums" style={{ color: item.text }}>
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
  showCache,
  onToggle
}: {
  buckets: Bucket[]
  showCache: boolean
  onToggle: () => void
}): React.JSX.Element {
  return (
    <Card>
      <CardHeader>
        <CardTitle>用量趋势</CardTitle>
        <CardDescription>柱高为输入与输出之和，缓存读取单独计量。</CardDescription>
        <CardAction className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <i className={series.input.swatch} />
            输入
          </span>
          <span className="flex items-center gap-1">
            <i className={series.output.swatch} />
            输出
          </span>
          <Button
            size="xs"
            variant={showCache ? 'secondary' : 'outline'}
            aria-pressed={showCache}
            onClick={onToggle}
          >
            <i className={series.read.swatch} />
            缓存读取
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ChartContainer config={series} className={`h-44 ${focusStyle}`}>
          <ComposedChart
            accessibilityLayer
            data={buckets}
            margin={chartMargin}
            aria-label="用量趋势，左右方向键查看每个时段的用量"
          >
            <CartesianGrid vertical={false} stroke="var(--ac-grid)" />
            <XAxis {...timeAxis} />
            <YAxis {...countAxis} />
            <ChartTooltip cursor={false} includeHidden content={usageTooltip} />
            <Bar
              dataKey="input"
              stackId="usage"
              fill="var(--color-input)"
              shape={InputBar}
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
            <Line
              hide={!showCache}
              dataKey="read"
              stroke="var(--color-read)"
              strokeWidth={2.4}
              strokeDasharray="5 3"
              shape={CacheCurve}
              dot={CachePoint}
              activeDot={{ stroke: 'var(--card)', fill: 'var(--ac-cache)' }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
