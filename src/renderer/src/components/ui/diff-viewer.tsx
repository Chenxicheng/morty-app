import { type ComponentProps, useState } from 'react'
import { cva } from 'class-variance-authority'
import parseDiff from 'parse-diff'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { CodeBlock, CodeBlockContent } from '@/components/ui/code-block'

type DiffLineType = 'add' | 'del' | 'normal' | 'marker'

interface ParsedLine {
  type: DiffLineType
  content: string
  oldLineNumber?: number | undefined
  newLineNumber?: number | undefined
}

interface ParsedHunk {
  header: string
  lines: ParsedLine[]
}

interface ParsedFile {
  oldName?: string | undefined
  newName?: string | undefined
  hunks: ParsedHunk[]
  additions: number
  deletions: number
}

interface SplitLinePair {
  left: ParsedLine | null
  right: ParsedLine | null
}

function parsePatch(patch: string): ParsedFile[] {
  const files = parseDiff(patch)
  return files.map((file) => {
    const hunks = file.chunks.map((chunk) => {
      const lines: ParsedLine[] = []
      for (const change of chunk.changes) {
        if (change.content.startsWith('\\')) {
          lines.push({ type: 'marker', content: change.content })
        } else if (change.type === 'add') {
          lines.push({
            type: 'add',
            content: change.content.slice(1),
            newLineNumber: change.ln
          })
        } else if (change.type === 'del') {
          lines.push({
            type: 'del',
            content: change.content.slice(1),
            oldLineNumber: change.ln
          })
        } else {
          lines.push({
            type: 'normal',
            content: change.content.slice(1),
            oldLineNumber: change.ln1,
            newLineNumber: change.ln2
          })
        }
      }
      return { header: chunk.content, lines }
    })

    const lines = hunks.flatMap((hunk) => hunk.lines)
    let additions = 0
    let deletions = 0
    for (const line of lines) {
      if (line.type === 'add') additions++
      if (line.type === 'del') deletions++
    }
    return {
      oldName: file.from,
      newName: file.to,
      hunks,
      additions,
      deletions
    }
  })
}

function pairLinesForSplit(lines: ParsedLine[]): SplitLinePair[] {
  const pairs: SplitLinePair[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]!
    if (line.type === 'normal') {
      pairs.push({ left: line, right: line })
      i++
    } else if (line.type === 'del') {
      const deletions: ParsedLine[] = []
      while (i < lines.length && lines[i]!.type === 'del') {
        deletions.push(lines[i]!)
        i++
      }
      const additions: ParsedLine[] = []
      while (i < lines.length && lines[i]!.type === 'add') {
        additions.push(lines[i]!)
        i++
      }
      const maxLen = Math.max(deletions.length, additions.length)
      for (let j = 0; j < maxLen; j++) {
        pairs.push({
          left: deletions[j] ?? null,
          right: additions[j] ?? null
        })
      }
    } else {
      pairs.push({ left: null, right: line })
      i++
    }
  }
  return pairs
}

const diffLineVariants = cva('flex', {
  variants: {
    type: {
      add: 'bg-[var(--diff-add-bg,var(--_diff-add-bg))] shadow-[inset_2px_0_0_var(--diff-add-rule,var(--color-green-500))] [--_diff-add-bg:color-mix(in_oklab,var(--color-green-500)_8%,transparent)] dark:[--_diff-add-bg:color-mix(in_oklab,var(--color-green-500)_15%,transparent)]',
      del: 'bg-[var(--diff-del-bg,var(--_diff-del-bg))] shadow-[inset_2px_0_0_var(--diff-del-rule,var(--color-red-500))] [--_diff-del-bg:color-mix(in_oklab,var(--color-red-500)_8%,transparent)] dark:[--_diff-del-bg:color-mix(in_oklab,var(--color-red-500)_15%,transparent)]',
      normal: '',
      marker: '',
      empty: ''
    }
  },
  defaultVariants: {
    type: 'normal'
  }
})

const diffLineTextVariants = cva('', {
  variants: {
    type: {
      add: 'text-success',
      del: 'text-destructive',
      normal: '',
      marker: '',
      empty: ''
    }
  },
  defaultVariants: {
    type: 'normal'
  }
})

interface DiffViewerLineProps extends ComponentProps<'div'> {
  line: ParsedLine
  showLineNumbers?: boolean | undefined
}

function DiffViewerLine({
  line,
  showLineNumbers = true,
  className,
  ...props
}: DiffViewerLineProps): React.JSX.Element {
  const indicator =
    line.type === 'add' ? '+' : line.type === 'del' ? '-' : line.type === 'marker' ? '' : ' '

  return (
    <div
      data-slot="diff-viewer-line"
      data-type={line.type}
      className={cn(diffLineVariants({ type: line.type }), className)}
      {...props}
    >
      {showLineNumbers && (
        <span
          data-slot="diff-viewer-line-number"
          className="text-muted-foreground w-12 shrink-0 px-2 text-end tabular-nums select-none"
        >
          {line.type === 'marker'
            ? ''
            : line.type === 'del'
              ? line.oldLineNumber
              : line.type === 'add'
                ? line.newLineNumber
                : line.oldLineNumber}
        </span>
      )}
      <span
        data-slot="diff-viewer-indicator"
        className={cn(
          'w-4 shrink-0 text-center select-none',
          diffLineTextVariants({ type: line.type })
        )}
      >
        {indicator}
      </span>
      <span data-slot="diff-viewer-content" className="flex-1 pe-3.5 break-all whitespace-pre-wrap">
        {line.content}
      </span>
    </div>
  )
}

interface DiffViewerSplitLineProps extends ComponentProps<'div'> {
  pair: SplitLinePair
  showLineNumbers?: boolean | undefined
}

function DiffViewerSplitLine({
  pair,
  showLineNumbers = true,
  className,
  ...props
}: DiffViewerSplitLineProps): React.JSX.Element {
  const { left, right } = pair

  return (
    <div data-slot="diff-viewer-split-line" className={cn('flex', className)} {...props}>
      <div
        data-slot="diff-viewer-split-left"
        data-type={left?.type ?? 'empty'}
        className={cn(
          'border-foreground/10 flex w-1/2 border-e',
          diffLineVariants({ type: left?.type ?? 'empty' })
        )}
      >
        {showLineNumbers && (
          <span className="text-muted-foreground w-12 shrink-0 px-2 text-end tabular-nums select-none">
            {left?.oldLineNumber ?? ''}
          </span>
        )}
        <span
          className={cn(
            'w-4 shrink-0 text-center select-none',
            diffLineTextVariants({ type: left?.type ?? 'empty' })
          )}
        >
          {left ? (left.type === 'del' ? '-' : left.type === 'marker' ? '' : ' ') : ''}
        </span>
        <span className="flex-1 pe-3.5 break-all whitespace-pre-wrap">{left?.content ?? ''}</span>
      </div>
      <div
        data-slot="diff-viewer-split-right"
        data-type={right?.type ?? 'empty'}
        className={cn('flex w-1/2', diffLineVariants({ type: right?.type ?? 'empty' }))}
      >
        {showLineNumbers && (
          <span className="text-muted-foreground w-12 shrink-0 px-2 text-end tabular-nums select-none">
            {right?.newLineNumber ?? ''}
          </span>
        )}
        <span
          className={cn(
            'w-4 shrink-0 text-center select-none',
            diffLineTextVariants({ type: right?.type ?? 'empty' })
          )}
        >
          {right ? (right.type === 'add' ? '+' : right.type === 'marker' ? '' : ' ') : ''}
        </span>
        <span className="flex-1 pe-3.5 break-all whitespace-pre-wrap">{right?.content ?? ''}</span>
      </div>
    </div>
  )
}

export function DiffViewer({
  patch,
  splitAllowed
}: {
  patch: string
  splitAllowed: boolean
}): React.JSX.Element {
  const [split, setSplit] = useState(false)
  const [open, setOpen] = useState(false)
  const files = parsePatch(patch)
  if (!files.length || files.some((file) => !file.hunks.length))
    return (
      <CodeBlock>
        <CodeBlockContent>{patch}</CodeBlockContent>
      </CodeBlock>
    )
  const long = files.some((file) => file.hunks.some((h) => h.lines.length > 24))
  return (
    <div
      data-slot="diff-viewer"
      className="min-w-0 overflow-hidden rounded-lg border text-foreground"
    >
      {files.map((file, index) => (
        <div key={index}>
          <div className="flex flex-wrap items-center gap-2 bg-muted/50 px-3 py-2 text-xs">
            <span className="min-w-0 flex-1 font-mono wrap-anywhere">
              {file.newName ?? file.oldName}
            </span>
            <span className="text-success">+{file.additions}</span>
            <span className="text-destructive">−{file.deletions}</span>
            {splitAllowed && (
              <ButtonGroup aria-label="文件变更布局">
                {[false, true].map((mode) => (
                  <Button
                    key={String(mode)}
                    size="xs"
                    aria-pressed={mode === split}
                    variant={mode === split ? 'secondary' : 'outline'}
                    onClick={() => setSplit(mode)}
                  >
                    {mode ? '并排' : '单栏'}
                  </Button>
                ))}
              </ButtonGroup>
            )}
          </div>
          {file.hunks.map((h, i) => {
            const lines = open ? h.lines : h.lines.slice(0, 24)
            return (
              <div key={i} className="font-mono text-xs leading-5">
                <div className="border-y bg-muted px-3 py-1 text-muted-foreground">{h.header}</div>
                {split && splitAllowed
                  ? pairLinesForSplit(lines).map((pair, j) => (
                      <DiffViewerSplitLine pair={pair} key={j} />
                    ))
                  : lines.map((line, j) => <DiffViewerLine key={j} line={line} />)}
                {!open && lines.length < h.lines.length && (
                  <p className="px-3 text-muted-foreground">
                    另有 {h.lines.length - lines.length} 行
                  </p>
                )}
              </div>
            )
          })}
        </div>
      ))}
      {long && (
        <Button variant="ghost" size="sm" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? '收起变更' : '展开全部变更'}
        </Button>
      )}
    </div>
  )
}
