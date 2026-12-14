import { Skeleton } from '@/components/ui/skeleton'

export function SessionSkeleton(): React.JSX.Element {
  return (
    <div
      role="status"
      aria-label="正在读取会话"
      className="h-full overflow-hidden bg-background [&_*]:motion-reduce:animate-none"
    >
      <div className="mx-auto max-w-3xl space-y-10 px-8 pt-14">
        {['w-2/3', 'w-2/5'].map((width) => (
          <div key={width} className="space-y-6">
            <Skeleton className={'ml-auto h-12 rounded-3xl ' + width} />
            <div className="space-y-3">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-3/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
