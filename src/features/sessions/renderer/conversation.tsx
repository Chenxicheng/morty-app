import { FindBar } from './find-bar'
import { useMessageScroller, useMessageScrollerScrollable } from '@shadcn/react/message-scroller'
import { useState, useRef, useLayoutEffect } from 'react'
import { ChevronRight, GitFork, X } from 'lucide-react'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import type { TaskSummary } from '../shared/detail'
import { Steps } from './steps'
import { Message, MessageContent, MessageHeader } from '@/components/ui/message'
import { Bubble, BubbleContent } from '@/components/ui/bubble'
import {
  MessageScrollerProvider,
  MessageScroller,
  MessageScrollerViewport,
  MessageScrollerContent,
  MessageScrollerItem
} from '@/components/ui/message-scroller'
import type { SessionDetail } from '../shared/detail'
import { format } from '../../usage/renderer/format'
import { Reply } from './reply'

const stamp = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
})
type ConversationProps = {
  id: string
  detail: SessionDetail
  visible: boolean
  taskId?: string
}
function Latest(): React.JSX.Element | null {
  const { scrollToEnd } = useMessageScroller()
  const { end } = useMessageScrollerScrollable()
  return end ? (
    <Button
      variant="outline"
      size="sm"
      aria-label="查看最新"
      className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full shadow-sm"
      onClick={() => scrollToEnd({ behavior: 'instant' })}
    >
      查看最新
    </Button>
  ) : null
}

function Task({
  task,
  detail,
  id,
  onOpenChange
}: {
  task: TaskSummary
  detail: SessionDetail
  id: string
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  return (
    <Sheet onOpenChange={onOpenChange}>
      <SheetTrigger
        aria-label={task.title}
        render={
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2 h-auto min-h-8 max-w-full self-start rounded-md py-1 text-left font-normal whitespace-normal"
          />
        }
      >
        <GitFork aria-hidden="true" />
        <span className="min-w-0 wrap-anywhere">{task.title}</span>
        <span className="min-w-0 text-xs wrap-anywhere text-muted-foreground tabular-nums">
          {task.model ?? '模型未知'} · {task.total === null ? '—' : format.format(task.total)} Token
        </span>
        {task.status === 'cancelled' && <span className="text-warning">已取消</span>}
        <ChevronRight className="text-muted-foreground" aria-hidden="true" />
      </SheetTrigger>
      <SheetContent
        showCloseButton={false}
        className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[min(560px,48vw)] motion-reduce:transition-none"
      >
        <SheetHeader className="shrink-0 flex-row items-center justify-between border-b py-3">
          <SheetTitle className="max-h-24 overflow-auto text-base wrap-anywhere">
            {task.title}
          </SheetTitle>
          <SheetClose aria-label="关闭子任务" render={<Button variant="ghost" size="icon-sm" />}>
            <X />
          </SheetClose>
        </SheetHeader>
        <Conversation detail={detail} id={id} taskId={task.id} visible />
      </SheetContent>
    </Sheet>
  )
}
export function Conversation({
  detail,
  id,
  taskId,
  visible
}: ConversationProps): React.JSX.Element {
  const viewport = useRef<HTMLDivElement>(null)
  const [drawer, setDrawer] = useState(false)
  const turns = taskId ? (detail.tasks.find((t) => t.id === taskId)?.turns ?? []) : detail.turns
  const active = visible && !drawer
  const atEnd = useRef(true)
  const previousRevision = useRef(detail.revision)
  useLayoutEffect(() => {
    if (previousRevision.current === detail.revision) return
    previousRevision.current = detail.revision
    const node = viewport.current
    if (active && atEnd.current && node) node.scrollTo({ top: node.scrollHeight })
  }, [detail.revision, active])
  const unassigned = taskId ? [] : detail.unassigned
  if (!turns.length && !unassigned.length)
    return (
      <p role="status" className="m-auto text-sm text-muted-foreground">
        未记录对话正文
      </p>
    )
  return (
    <MessageScrollerProvider defaultScrollPosition="last-anchor" scrollPreviousItemPeek={0}>
      <MessageScroller>
        <FindBar active={active} viewport={viewport} revision={detail.revision} drawer={!!taskId} />
        <MessageScrollerViewport
          ref={viewport}
          onScroll={(event) => {
            const node = event.currentTarget
            if (active) atEnd.current = node.scrollHeight - node.scrollTop - node.clientHeight < 8
          }}
          aria-label={taskId ? '子任务对话' : '主会话'}
        >
          <MessageScrollerContent className="mx-auto w-full max-w-[48rem] gap-9 px-8 pt-14 pb-9">
            {unassigned.length > 0 && (
              <MessageScrollerItem className="flex flex-col gap-2">
                <h2 className="text-sm font-medium">子任务</h2>
                {unassigned.map((task) => (
                  <Task
                    key={task.id}
                    task={task}
                    detail={detail}
                    id={id}
                    onOpenChange={setDrawer}
                  />
                ))}
              </MessageScrollerItem>
            )}
            {turns.map((turn) => (
              <MessageScrollerItem
                key={turn.id}
                messageId={turn.id}
                scrollAnchor
                className="space-y-6"
              >
                {turn.question && (
                  <Message align="end" role="article" aria-label="用户">
                    <MessageContent>
                      <Bubble variant="muted" className="max-w-[80%]">
                        <BubbleContent
                          data-find=""
                          className="rounded-3xl px-4 py-2.5 text-base leading-6 whitespace-pre-wrap wrap-anywhere"
                        >
                          {turn.question}
                        </BubbleContent>
                      </Bubble>
                    </MessageContent>
                  </Message>
                )}
                <Message role="article" aria-label="助理">
                  <MessageContent className="gap-3">
                    <MessageHeader className="flex-wrap gap-x-2 gap-y-1 px-0 text-[13px] leading-5 font-normal wrap-anywhere tabular-nums">
                      <time dateTime={new Date(turn.time).toISOString()}>
                        {stamp.format(turn.time)}
                      </time>
                      <span>·&nbsp; {turn.model ?? '模型未知'}</span>
                      <span>
                        ·&nbsp; 本轮 {turn.total === null ? '—' : format.format(turn.total)} Token
                        {turn.tasks.length > 0 ? '（含子任务）' : ''}
                        {detail.excludingCache ? ' · 不含缓存（估算）' : ''}
                      </span>
                    </MessageHeader>
                    {turn.steps.length > 0 && (
                      <Steps
                        steps={turn.steps}
                        source={{ id, taskId, revision: detail.revision }}
                      />
                    )}
                    {turn.tasks.map((task) => (
                      <Task
                        key={task.id}
                        task={task}
                        detail={detail}
                        id={id}
                        onOpenChange={setDrawer}
                      />
                    ))}
                    {turn.answer && (
                      <Bubble variant="ghost" className="w-full">
                        <BubbleContent className="w-full">
                          <Reply text={turn.answer} />
                        </BubbleContent>
                      </Bubble>
                    )}
                    {turn.issue && <p className="text-sm text-warning">{turn.issue}</p>}
                    {!turn.answer && !turn.issue && !turn.steps.length && (
                      <p className="text-sm text-muted-foreground">未记录对话正文</p>
                    )}
                  </MessageContent>
                </Message>
              </MessageScrollerItem>
            ))}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <Latest />
      </MessageScroller>
    </MessageScrollerProvider>
  )
}
