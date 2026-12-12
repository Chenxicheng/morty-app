import { memo } from 'react'
import { UsageLayout } from '@/components/business/usage-layout'
import { useReport, useUsage } from '../../usage/renderer/use-usage'
import { OverviewSkeleton } from './overview-skeleton'
import UsageRanking from './usage-ranking'
import { UsageSummary } from './usage-summary'
import { UsageTrend } from './usage-trend'

const Summary = memo(UsageSummary)
const Trend = memo(UsageTrend)

export default function OverviewPage({ visible }: { visible: boolean }): React.JSX.Element | null {
  const { selectCacheMode } = useUsage()
  const { report, retryQuery } = useReport(visible, window.usage.overview)
  if (!visible) return null
  return (
    <UsageLayout
      className="usage-overview @container/overview"
      report={report}
      retryQuery={retryQuery}
      skeleton={<OverviewSkeleton />}
    >
      {report && report.sessions > 0 && (
        <>
          <Summary report={report} onSelectCacheMode={selectCacheMode} />
          {report.totals.replies > 0 && (
            <Trend
              excludingCache={report.excludingCache}
              buckets={report.buckets}
              bucketDays={report.bucketDays}
              showYear={report.start.slice(0, 4) !== report.today.slice(0, 4)}
            />
          )}
          <UsageRanking rows={report.model} />
        </>
      )}
    </UsageLayout>
  )
}
