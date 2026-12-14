import { Skeleton } from '@/components/ui/skeleton'
import { useState, useSyncExternalStore } from 'react'
import {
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
import { CodeBlock, CodeBlockContent } from '@/components/ui/code-block'
import { DiffViewer } from '@/components/ui/diff-viewer'
import type { DetailStep, ToolStep } from '../shared/detail'

const icons = new Map(
  Object.entries({
    read: <FileText />,
    edit: <FilePen />,
    write: <FilePlus />,
    bash: <Terminal />,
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

function ToolResult({ step, source }: { step: ToolStep; source: Source }): React.JSX.Element {
  const [full, setFull] = useState<string | null>()
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const failed = step.status === 'error'
  async function expand(): Promise<void> {
    if (full) {
      setOpen(!open)
      return
    }
    setLoading(true)
    const output = await window.usage.output({ ...source, callId: step.callId }).catch(() => null)
    setFull(output)
    setOpen(output !== null)
    setLoading(false)
  }
  return (
    <section className="min-w-0 space-y-1.5 text-sm">
      <TraceLine status={failed ? 'error' : undefined} className="text-foreground">
        <ToolName tool={step} />
        {failed && (
          <span className="shrink-0 text-destructive">{step.patch ? '失败 · 未应用' : '失败'}</span>
        )}
        {step.status === 'running' && (
          <span className="shrink-0 text-muted-foreground">未记录结果</span>
        )}
      </TraceLine>
      {step.input && (
        <div className="pl-6">
          <span className="text-xs">输入</span>
          <pre className="max-h-44 overflow-auto font-mono text-sm leading-[22px] text-foreground">
            {step.input}
          </pre>
        </div>
      )}
      {step.patch && <FileChange step={step} drawer={!!source.taskId} />}
      {step.output ? (
        <div className="pl-6">
          <span className="text-xs">{failed ? '错误' : '输出'}</span>
          <pre className="font-mono text-sm leading-[22px] text-foreground whitespace-pre-wrap wrap-anywhere">
            {open ? full : step.output}
          </pre>
          {full === null && <p role="alert">未能读取完整输出，请刷新后重试。</p>}
          {loading && (
            <div role="status" aria-label="正在读取完整输出" className="my-2 space-y-2">
              <Skeleton className="h-3 w-4/5 motion-reduce:animate-none" />
              <Skeleton className="h-3 w-2/3 motion-reduce:animate-none" />
            </div>
          )}
          {step.more && (
            <Button
              size="xs"
              variant="link"
              className="px-0"
              aria-expanded={open}
              disabled={loading}
              onClick={expand}
            >
              {open ? '收起输出' : '展开完整输出'}
            </Button>
          )}
        </div>
      ) : (
        step.status === 'completed' && !step.patch && <p className="pl-6 text-xs">无文本输出</p>
      )}
    </section>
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
  let errors = 0
  for (const step of steps) {
    if (step.type !== 'tool') continue
    const key = (step.skill ? 'skill:' : 'tool:') + step.name
    if (step.status === 'error') errors++
    const current = names.get(key)
    if (current) current.count++
    else names.set(key, { tool: step, count: 1 })
  }
  return (
    <Trace>
      <TraceCollapsible>
        <TraceCollapsibleTrigger>
          <TraceLine className="flex-wrap gap-x-4 gap-y-1">
            {names.size === 0
              ? '执行过程'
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
        <TraceCollapsibleContent className="space-y-5">
          {steps.map((step, index) =>
            step.type === 'tool' ? (
              <ToolResult
                key={step.callId + (step.outputVersion ?? '')}
                step={step}
                source={source}
              />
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
