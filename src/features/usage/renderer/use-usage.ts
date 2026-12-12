import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { periods, type Period, type Filters } from '../shared/usage'
import type { RefreshResult } from '../shared/api'

const failed = {
  missing: '找不到 ~/.config/aipro/sessions，请在 Aipro 创建会话后重试。',
  invalid: '会话日志的格式无法识别，请检查 Aipro 会话文件后重试。',
  read: '无法读取会话目录，请检查本机目录和读取权限后重试。'
}

export const intervals = [
  { value: 0, label: '关闭' },
  { value: 5, label: '5 秒' },
  { value: 10, label: '10 秒' },
  { value: 30, label: '30 秒' },
  { value: 60, label: '1 分钟' },
  { value: 300, label: '5 分钟' },
  { value: 900, label: '15 分钟' },
  { value: 1800, label: '30 分钟' }
]

export function useUsageState(): {
  filters: Filters
  seconds: number
  version: string
  error: string
  checked: number
  busy: boolean
  refresh: () => void
  selectPeriod: (period: Period) => void
  selectSeconds: (seconds: number) => void
  selectCacheMode: (exclude: boolean) => void
} {
  const [period, setPeriod] = useState<Period>(
    () => periods.find((p) => p === localStorage.getItem('overview.period')) ?? '近 30 天'
  )
  const [seconds, setSeconds] = useState<number>(
    () =>
      intervals.find((i) => String(i.value) === localStorage.getItem('overview.seconds'))?.value ??
      5
  )
  const [excludeCache, setExcludeCache] = useState(
    () => localStorage.getItem('overview.excludeCache') === 'true'
  )
  const selectCacheMode = useCallback((exclude: boolean) => {
    setExcludeCache(exclude)
    localStorage.setItem('overview.excludeCache', String(exclude))
  }, [])
  function selectPeriod(p: Period): void {
    setPeriod(p)
    localStorage.setItem('overview.period', p)
  }

  function selectSeconds(value: number): void {
    setSeconds(value)
    localStorage.setItem('overview.seconds', String(value))
  }
  const filters = useMemo(() => ({ period, excludeCache }), [period, excludeCache])
  const [version, setVersion] = useState('')
  const [error, setError] = useState('')
  const [checked, setChecked] = useState(0)
  const [busy, setBusy] = useState(false)
  const manual = useRef<() => void>(() => {})
  useEffect(() => {
    let active = true
    let running = false
    let timer: ReturnType<typeof setInterval> | undefined
    async function refresh(): Promise<void> {
      if (!active || running || document.hidden) return
      running = true
      setBusy(true)
      const result: RefreshResult = await window.usage
        .refresh()
        .catch(() => ({ ok: false, issue: 'read' }) as const)
      running = false
      if (!active) return
      setBusy(false)
      if (!result.ok) {
        setError(failed[result.issue])
        return
      }
      setVersion(result.today + '/' + result.revision)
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
  }, [seconds])

  return {
    filters,
    seconds,
    version,
    error,
    checked,
    busy,
    refresh: () => manual.current(),
    selectPeriod,
    selectSeconds,
    selectCacheMode
  }
}

export const UsageContext = createContext<ReturnType<typeof useUsageState> | null>(null)
export function useUsage(): ReturnType<typeof useUsageState> {
  const value = useContext(UsageContext)
  if (!value) throw new Error('Usage state missing')
  return value
}

export function useReport<T>(
  visible: boolean,
  query: (filters: Filters) => Promise<T>
): { report?: T; retryQuery?: () => void } {
  const { filters, version } = useUsage()
  const [report, setReport] = useState<T>()
  const [failedQuery, setFailedQuery] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!visible || !version) return
    let active = true
    query(filters).then(
      (data) => {
        if (!active) return
        setReport(data)
        setFailedQuery(false)
      },
      () => {
        if (active) setFailedQuery(true)
      }
    )
    return () => {
      active = false
    }
  }, [visible, version, filters, query, attempt])
  return { report, retryQuery: failedQuery ? () => setAttempt((value) => value + 1) : undefined }
}
