import { RefreshCwIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

export function RefreshButton({
  busy,
  checked,
  error,
  refresh
}: {
  busy: boolean
  checked: number
  error: string
  refresh: () => void
}): React.JSX.Element {
  const triggerId = useId()
  const [open, setOpen] = useState(false)
  const [clicked, setClicked] = useState(false)
  const status = busy
    ? '正在刷新…'
    : error
      ? '刷新失败，请查看下方提示'
      : checked
        ? '已检查 ' + new Date(checked).toLocaleTimeString('zh-CN')
        : '立即刷新'
  return (
    <Tooltip
      triggerId={triggerId}
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setClicked(false)
      }}
    >
      <TooltipTrigger
        id={triggerId}
        closeOnClick={false}
        render={
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="立即刷新"
            aria-describedby={open ? triggerId + '-status' : undefined}
            className="group"
          />
        }
        onClick={() => {
          setClicked(true)
          setOpen(true)
          if (!busy) refresh()
        }}
      >
        <RefreshCwIcon
          aria-hidden="true"
          className={
            clicked && busy
              ? 'motion-safe:animate-spin'
              : 'motion-safe:transition-transform motion-safe:group-hover:rotate-[50deg] motion-safe:group-focus-visible:rotate-[50deg]'
          }
        />
      </TooltipTrigger>
      <TooltipContent role="tooltip" id={triggerId + '-status'} side="bottom" align="end">
        <span aria-live="polite">{clicked ? status : '立即刷新'}</span>
      </TooltipContent>
    </Tooltip>
  )
}
