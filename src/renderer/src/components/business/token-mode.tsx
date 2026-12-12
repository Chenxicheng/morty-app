import { Button } from '@/components/ui/button'
import { ChevronDown } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem
} from '@/components/ui/dropdown-menu'

export function TokenMode({
  canEstimateUncached,
  excludingCache,
  onSelectCacheMode
}: {
  canEstimateUncached: boolean
  excludingCache: boolean
  onSelectCacheMode: (exclude: boolean) => void
}): React.JSX.Element {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="sm" className="-ms-1 h-auto gap-1 px-1 py-0 text-sm" />
        }
        title="切换总 Token 统计口径"
      >
        {excludingCache ? '总 Token · 不含缓存（估算）' : '总 Token（按记录）'}
        <ChevronDown className="size-3.5" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <div className="px-2 py-1 text-xs text-muted-foreground">Token 汇总</div>
        <DropdownMenuRadioGroup
          aria-label="总 Token 统计口径"
          value={excludingCache ? 'exclude' : 'recorded'}
          onValueChange={(value) => onSelectCacheMode(value === 'exclude')}
        >
          <DropdownMenuRadioItem closeOnClick value="exclude" disabled={!canEstimateUncached}>
            <span>
              不含缓存（估算）
              <small className="block text-xs text-muted-foreground">
                输入扣除缓存读取，再加输出
              </small>
            </span>
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem closeOnClick value="recorded">
            <span>
              按记录
              <small className="block text-xs text-muted-foreground">
                会话记录的输入与输出之和
              </small>
            </span>
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
