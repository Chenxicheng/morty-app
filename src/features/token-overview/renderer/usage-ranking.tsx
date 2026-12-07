import { memo } from 'react'
import { useTable, type CellContext, type ColumnDef } from '@tanstack/react-table'
import { Frame, FrameHeader, FrameTitle, FramePanel } from '@/components/ui/reui/frame'
import {
  DataGrid,
  DataGridContainer,
  dataGridFeatures,
  type DataGridFeatures
} from '@/components/ui/reui/data-grid/data-grid'
import { DataGridTable } from '@/components/ui/reui/data-grid/data-grid-table'
import { compact, format, type Ranking } from './report'

const numeric = { headerClassName: 'text-center', cellClassName: 'text-right tabular-nums' }
const columns: ColumnDef<DataGridFeatures, Ranking>[] = [
  {
    accessorKey: 'name',
    header: '模型',
    size: 150,
    meta: { headerClassName: 'text-center', cellClassName: 'font-medium wrap-anywhere' }
  },
  ...(
    [
      ['total', '总 Token', 84, ''],
      ['input', '输入', 84, 'text-(--ac-metric-input)'],
      ['output', '输出', 72, 'text-(--ac-metric-output)']
    ] as const
  ).map(([key, header, size, color]) => ({
    accessorKey: key,
    header,
    size,
    cell: ({ row }: CellContext<DataGridFeatures, Ranking, unknown>) => (
      <span title={format.format(row.original[key])}>{compact.format(row.original[key])}</span>
    ),
    meta: { ...numeric, cellClassName: `${numeric.cellClassName} ${color}` }
  })),
  {
    accessorKey: 'share',
    header: '用量占比',
    size: 138,
    cell: ({ row }) => (
      <span className="grid grid-cols-[minmax(0,1fr)_6ch] items-center gap-2">
        <span aria-hidden="true" className="flex h-1.5 overflow-hidden rounded-full bg-muted">
          <i
            className="h-full bg-muted-foreground"
            style={{ width: row.original.share * 100 + '%' }}
          />
        </span>
        <span>{(row.original.share * 100).toFixed(1)}%</span>
      </span>
    ),
    meta: numeric
  },
  {
    accessorKey: 'replies',
    header: '有用量的回复',
    size: 72,
    cell: ({ row }) => (
      <span className="text-(--ac-metric-replies)">{format.format(row.original.replies)}</span>
    ),
    meta: numeric
  }
]

function UsageRanking({ rows }: { rows: Ranking[] }): React.JSX.Element {
  const table = useTable({
    manualPagination: true,
    features: dataGridFeatures,
    columns,
    data: rows,
    getRowId: (r) => r.name
  })
  return (
    <Frame spacing="sm">
      <FrameHeader>
        <FrameTitle>用量排名</FrameTitle>
      </FrameHeader>
      <FramePanel className="overflow-x-auto px-[calc(var(--frame-panel-header-px)-1px)] py-0">
        <DataGrid
          table={table}
          recordCount={rows.length}
          tableLayout={{ dense: true }}
          tableClassNames={{ edgeCell: 'first:ps-0 last:pe-0' }}
        >
          <DataGridContainer>
            <DataGridTable />
          </DataGridContainer>
        </DataGrid>
      </FramePanel>
    </Frame>
  )
}

export default memo(UsageRanking)
