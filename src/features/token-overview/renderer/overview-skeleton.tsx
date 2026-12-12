import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

function RankingSkeleton(): React.JSX.Element {
  return (
    <Card aria-label="正在加载模型排名" aria-busy="true">
      <CardContent className="space-y-3">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-6 w-full" />
      </CardContent>
    </Card>
  )
}

export function OverviewSkeleton(): React.JSX.Element {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-4">
      <span className="sr-only">正在读取会话用量</span>
      <Card>
        <CardContent className="grid gap-5 @min-[34rem]/overview:grid-cols-2 @min-[52rem]/overview:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="space-y-3">
              <Skeleton className="h-7 w-28" />
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-3 w-24" />
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-44 w-full" />
        </CardContent>
      </Card>
      <RankingSkeleton />
    </div>
  )
}
