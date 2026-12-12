export const format = new Intl.NumberFormat('zh-CN')
export const compact = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumSignificantDigits: 3
})

export function durationLabel(ms: number | null): string {
  if (ms === null) return '—'
  if (ms === 0) return '0 秒'
  if (ms < 1000) return '<1 秒'
  if (ms < 60000) return Math.floor(ms / 1000) + ' 秒'
  const minutes = Math.floor(ms / 60000)
  return minutes < 60
    ? minutes + ' 分钟'
    : Math.floor(minutes / 60) + ' 小时 ' + (minutes % 60) + ' 分钟'
}
