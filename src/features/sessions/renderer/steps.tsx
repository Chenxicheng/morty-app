import { Skeleton } from '@/components/ui/skeleton'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  Brain,
  CircleAlert,
  FileText,
  FilePlus,
  FilePen,
  Plug,
  Search,
  Sparkles,
  Terminal,
  Wrench
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle
} from '@/components/ui/trace'
import { CodeBlock, CodeBlockContent, CodeBlockCopyButton } from '@/components/ui/code-block'
import { DiffViewer } from '@/components/ui/diff-viewer'
import { useUsage } from '../../usage/renderer/use-usage'
import { durationLabel } from '../../usage/renderer/format'
import type { DetailStep, ToolStep } from '../shared/detail'

const icons = new Map(
  Object.entries({
    read: <FileText />,
    edit: <FilePen />,
    write: <FilePlus />,
    bash: <Terminal />,
    shell: <Terminal />,
    grep: <Search />,
    glob: <Search />,
    search: <Search />
  })
)
const wideWindow = window.matchMedia('(min-width: 1200px)')
function subscribeWidth(listener: () => void): () => void {
  wideWindow.addEventListener('change', listener)
  return () => wideWindow.removeEventListener('change', listener)
}
function FileChange({
  step,
  drawer
}: {
  step: ToolStep
  drawer: boolean
}): React.JSX.Element | null {
  const wide = useSyncExternalStore(subscribeWidth, () => wideWindow.matches)
  if (!step.patch) return null
  if (step.status !== 'completed')
    return (
      <CodeBlock>
        <CodeBlockContent className="text-sm leading-[22px]">{step.patch}</CodeBlockContent>
      </CodeBlock>
    )
  return <DiffViewer patch={step.patch} splitAllowed={!drawer && wide} />
}
type Source = { id: string; taskId?: string; revision: string }
function ToolName({
  tool,
  summary = false
}: {
  tool: ToolStep
  summary?: boolean
}): React.JSX.Element {
  const mcp = !tool.skill && /^mcp__.+__.+$/i.test(tool.name)
  const icon = tool.skill ? (
    <Sparkles />
  ) : mcp ? (
    <Plug />
  ) : (
    (icons.get(tool.name.toLowerCase()) ?? <Wrench />)
  )
  return (
    <>
      <TraceIcon className="text-muted-foreground">{icon}</TraceIcon>
      <TraceTitle
        className={mcp ? 'font-medium text-foreground' : 'font-medium'}
        data-find={summary ? '' : undefined}
      >
        {tool.skill ? 'Skill · ' : ''}
        {tool.name || '工具调用（名称未记录）'}
      </TraceTitle>
    </>
  )
}

type ToolProps = { step: ToolStep; source: Source }

function ToolText({ label, text }: { label: string; text: string }): React.JSX.Element {
  return (
    <div className="relative min-w-0">
      <div className="absolute top-1.5 right-4 z-10 rounded-md bg-muted">
        <CodeBlockCopyButton value={text} iconLabel={'复制' + label} />
      </div>
      <CodeBlockContent
        aria-label={label}
        className="max-h-[calc(10lh+1rem)] py-2 pr-12 text-sm [--scroll-fade-mask:none] leading-[22px] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50"
      >
        {label === '命令' ? (
          <span>
            <span aria-hidden="true" className="select-none text-muted-foreground">
              ${' '}
            </span>
            {text}
          </span>
        ) : (
          text
        )}
      </CodeBlockContent>
    </div>
  )
}

function ToolOutput({ step, source }: ToolProps): React.JSX.Element {
  const block = useRef<HTMLDivElement>(null)
  const { refresh } = useUsage()
  const [full, setFull] = useState<string>()
  const [failedRevision, setFailedRevision] = useState<string>()
  const { id, taskId, revision } = source
  const { outputVersion, callId } = step
  useEffect(() => {
    if (!outputVersion || full !== undefined || failedRevision === revision || !block.current)
      return
    let active = true
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      void window.usage
        .output({ id, taskId, revision, callId })
        .catch(() => null)
        .then((output) => {
          if (!active) return
          if (output === null) setFailedRevision(revision)
          else setFull(output)
        })
    })
    observer.observe(block.current)
    return () => {
      active = false
      observer.disconnect()
    }
  }, [outputVersion, full, failedRevision, id, taskId, revision, callId])
  const label = step.status === 'error' ? '错误' : '输出'
  return (
    <div ref={block} className="min-w-0">
      {failedRevision === revision ? (
        <div role="alert" className="flex items-center gap-2 px-3 py-2 text-sm">
          未能读取完整输出
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              refresh()
              setFailedRevision(undefined)
            }}
          >
            刷新并重试
          </Button>
        </div>
      ) : outputVersion && full === undefined ? (
        <div role="status" aria-label="正在读取完整输出" className="space-y-3 px-3 py-3">
          <Skeleton className="h-3 w-4/5 bg-foreground/10 motion-reduce:animate-none" />
          <Skeleton className="h-3 w-2/3 bg-foreground/10 motion-reduce:animate-none" />
        </div>
      ) : (
        <ToolText text={full ?? step.output} label={label} />
      )}
    </div>
  )
}

function ToolResult({ step, source }: ToolProps): React.JSX.Element {
  const failed = step.status === 'error'
  const shell = step.command !== undefined
  let status = '未记录结果'
  if (failed) status = step.patch ? '失败 · 未应用' : '失败'
  else if (step.status === 'completed') status = '完成'
  else if (step.status === 'cancelled' || step.status === 'canceled') status = '已取消'
  const hasOutput = !!(step.output || step.outputVersion)
  const hasPanel = shell || !!step.input || hasOutput || step.exitCode !== undefined
  const summary = step.command ?? step.summary
  return (
    <TraceCollapsible defaultOpen data-slot="tool-call">
      <TraceCollapsibleTrigger className="w-full">
        <TraceLine className="w-full min-w-0" status={failed ? 'error' : undefined}>
          {shell ? (
            <>
              <TraceIcon>
                <Terminal />
              </TraceIcon>
              <TraceTitle className="shrink-0 font-medium">命令执行{status}</TraceTitle>
            </>
          ) : (
            <>
              <ToolName tool={step} />
              {status !== '完成' && <span className="shrink-0">{status}</span>}
            </>
          )}
          {summary && <span className="min-w-0 truncate text-muted-foreground">{summary}</span>}
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent className="ml-0 space-y-2 border-0 p-0">
        {hasPanel && (
          <CodeBlock className="rounded-xl border-border bg-muted dark:bg-muted">
            {shell && <div className="px-3 pt-2 text-[13px] text-muted-foreground">Shell</div>}
            {step.command !== undefined && <ToolText label="命令" text={step.command} />}
            {step.input &&
              (shell ? (
                <TraceCollapsible>
                  <TraceCollapsibleTrigger className="mx-3 mb-1 text-xs">
                    其他参数
                  </TraceCollapsibleTrigger>
                  <TraceCollapsibleContent className="m-0 border-0 p-0">
                    <ToolText label="参数" text={step.input} />
                  </TraceCollapsibleContent>
                </TraceCollapsible>
              ) : (
                <ToolText label="输入" text={step.input} />
              ))}
            {hasOutput ? (
              <div className={step.input || shell ? 'border-t border-border' : undefined}>
                <ToolOutput key={step.outputVersion} step={step} source={source} />
              </div>
            ) : step.status === 'completed' && !step.patch ? (
              <p className="px-3 py-2 text-xs text-muted-foreground">无文本输出</p>
            ) : null}
            {step.exitCode !== undefined && (
              <p className="px-3 pb-2 text-right text-[13px] text-muted-foreground tabular-nums">
                退出码 {step.exitCode}
              </p>
            )}
          </CodeBlock>
        )}
        {!hasPanel && !step.patch && step.status === 'completed' && (
          <p className="text-sm text-muted-foreground">无文本输出</p>
        )}
        {step.patch && <FileChange step={step} drawer={!!source.taskId} />}
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}

function Thinking({
  step,
  onOpenChange
}: {
  onOpenChange?: (open: boolean) => void
  step: Extract<DetailStep, { type: 'reasoning' }>
}): React.JSX.Element {
  return (
    <TraceCollapsible onOpenChange={onOpenChange}>
      <TraceCollapsibleTrigger data-thinking="">
        <TraceLine>
          <TraceIcon>
            <Brain />
          </TraceIcon>
          <TraceTitle>
            思考
            {step.durationMs !== undefined &&
              ' ' + (step.durationMs < 1000 ? '不到 1 秒' : durationLabel(step.durationMs))}
          </TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent>
        <div
          tabIndex={0}
          role="region"
          aria-label="思考原文"
          className="max-h-64 overflow-auto pr-2 text-sm leading-[22px] whitespace-pre-wrap wrap-anywhere text-foreground focus-visible:outline-ring"
        >
          {step.text}
        </div>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}

export function Steps({
  steps,
  source
}: {
  steps: DetailStep[]
  source: Source
}): React.JSX.Element {
  const names = new Map<string, { tool: ToolStep; count: number }>()
  const single = steps.length === 1 && steps[0].type === 'reasoning'
  const [expanded, setExpanded] = useState(false)
  let thoughts = 0
  let errors = 0
  for (const step of steps) {
    if (step.type === 'reasoning') thoughts++
    if (step.type !== 'tool') continue
    const key = (step.skill ? 'skill:' : 'tool:') + step.name
    if (step.status === 'error') errors++
    const current = names.get(key)
    if (current) current.count++
    else names.set(key, { tool: step, count: 1 })
  }
  return (
    <Trace>
      <TraceCollapsible open={single || expanded} onOpenChange={setExpanded}>
        {!single && (
          <TraceCollapsibleTrigger>
            <TraceLine className="flex-wrap gap-x-4 gap-y-1">
              {thoughts > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <TraceIcon>
                    <Brain />
                  </TraceIcon>
                  思考{thoughts > 1 && ' ×' + thoughts}
                </span>
              )}
              {names.size === 0
                ? !thoughts && '执行过程'
                : [...names]
                    .sort((a, b) => Number(b[1].tool.skill) - Number(a[1].tool.skill))
                    .map(([key, { tool, count }]) => (
                      <span key={key} className="inline-flex min-w-0 items-center gap-1.5">
                        <ToolName tool={tool} summary />
                        {count > 1 && <span>×{count}</span>}
                      </span>
                    ))}
              {errors > 0 && (
                <span className="inline-flex items-center gap-1 text-destructive">
                  <CircleAlert className="size-4" />
                  {errors} 次失败
                </span>
              )}
            </TraceLine>
          </TraceCollapsibleTrigger>
        )}
        <TraceCollapsibleContent className={single ? 'm-0 border-0 p-0' : 'space-y-4'}>
          {steps.map((step, index) =>
            step.type === 'tool' ? (
              <ToolResult key={step.callId} step={step} source={source} />
            ) : step.type === 'reasoning' ? (
              <Thinking key={step.id} step={step} onOpenChange={single ? setExpanded : undefined} />
            ) : (
              <p key={index} className="text-sm leading-[22px] whitespace-pre-wrap text-foreground">
                {step.text}
              </p>
            )
          )}
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}
