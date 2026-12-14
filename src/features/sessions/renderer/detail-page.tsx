import { useEffect, useRef, useState } from 'react'
import { RefreshButton } from '@/components/business/refresh-button'
import { Button } from '@/components/ui/button'
import { SessionSkeleton } from './session-skeleton'
import { useUsage } from '../../usage/renderer/use-usage'
import type { SessionDetail } from '../shared/detail'
import { Conversation } from './conversation'

export default function DetailPage({
  id,
  visible
}: {
  id: string
  visible: boolean
}): React.JSX.Element {
  const {
    checked,
    busy,
    error,
    refresh,
    filters: { excludeCache }
  } = useUsage()
  const [detail, setDetail] = useState<SessionDetail>()
  const [issue, setIssue] = useState('')
  const last = useRef<{ revision: string; excludeCache: boolean } | null>(null)
  useEffect(() => {
    if (!visible) return
    let active = true
    const previous = last.current?.excludeCache === excludeCache ? last.current.revision : undefined
    window.usage.detail({ id, previous, excludeCache }).then(
      (result) => {
        if (!active) return
        if (result.status === 'ok') {
          last.current = { revision: result.detail.revision, excludeCache }
          setDetail(result.detail)
        }
        if (result.status === 'missing') {
          last.current = null
          setDetail(undefined)
        }
        setIssue(
          result.status === 'missing'
            ? '这条会话已移除'
            : result.status === 'error'
              ? '读取会话失败'
              : ''
        )
      },
      () => {
        if (active) setIssue('读取会话失败')
      }
    )
    return () => {
      active = false
    }
  }, [id, checked, excludeCache, visible])
  const message = error || issue
  return (
    <section aria-label="会话详情" className="relative flex h-full min-h-0 flex-col bg-background">
      <div className="absolute top-3 right-4 z-10">
        <RefreshButton busy={busy} checked={checked} error={message} refresh={refresh} />
      </div>
      {message && (
        <div
          role="alert"
          className="flex items-center justify-center gap-2 bg-destructive-muted px-14 py-3 text-sm text-destructive"
        >
          {message}
          <Button variant="outline" size="sm" onClick={refresh}>
            重试
          </Button>
        </div>
      )}
      {detail?.cacheFallback && (
        <div role="status" className="px-14 py-3 text-center text-sm text-muted-foreground">
          此会话有缓存写入或读取超过输入，全部用量按原始记录显示。
        </div>
      )}
      {detail ? (
        <Conversation detail={detail} id={id} visible={visible} />
      ) : (
        !message && <SessionSkeleton />
      )}
    </section>
  )
}
