import { useEffect, useRef, useState } from 'react'
import type { Snapshot, UsageResult } from '../shared/usage'

const failed = {
  missing: '找不到 ~/.config/aipro/sessions，请在 Aipro 创建会话后重试。',
  invalid: '会话日志的格式无法识别，请检查 Aipro 会话文件后重试。',
  read: '无法读取会话目录，请检查本机目录和读取权限后重试。'
}

export function useUsage(
  seconds: number,
  visible: boolean
): {
  snapshot?: Snapshot
  error: string
  checked: number
  busy: boolean
  refresh: () => void
} {
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const latest = useRef(0)
  const [error, setError] = useState('')
  const [checked, setChecked] = useState(0)
  const [busy, setBusy] = useState(false)
  const manual = useRef<() => void>(() => {})
  useEffect(() => {
    if (!visible) return
    let active = true
    let running = false
    let timer: ReturnType<typeof setInterval> | undefined
    async function refresh(): Promise<void> {
      if (!active || running || document.hidden) return
      running = true
      setBusy(true)
      const result: UsageResult = await window.tokenOverview
        .refresh(latest.current)
        .catch(() => ({ ok: false, issue: 'read' }) as const)
      running = false
      if (!active) return
      setBusy(false)
      if (!result.ok) {
        setError(failed[result.issue])
        return
      }
      if (result.snapshot) {
        latest.current = result.snapshot.revision
        setSnapshot(result.snapshot)
      }
      setError('')
      setChecked(Date.now())
    }
    function schedule(): void {
      clearInterval(timer)
      if (document.hidden) return
      void refresh()
      if (seconds > 0) timer = setInterval(refresh, seconds * 1000)
    }
    manual.current = () => {
      void refresh()
    }
    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [seconds, visible])
  return { snapshot, error, checked, busy, refresh: () => manual.current() }
}
