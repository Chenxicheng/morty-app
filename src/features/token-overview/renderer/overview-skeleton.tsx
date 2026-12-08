import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

export function RankingSkeleton(): React.JSX.Element {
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

export function OverviewSkeleton({ toolbar = false }: { toolbar?: boolean }): React.JSX.Element {
  return (
    <div
      role="status"
      aria-busy="true"
      className={
        toolbar
          ? 'mx-auto flex w-full max-w-[96rem] flex-col gap-4 p-4 lg:p-6'
          : 'flex flex-col gap-4'
      }
    >
      <span className="sr-only">正在读取会话用量</span>
      {toolbar && (
        <div className="flex justify-between">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-8 w-44" />
        </div>
      )}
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
