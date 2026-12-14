import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { ChevronDown, ChevronUp, X, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { Input } from '@/components/ui/input'

function findRanges(root: HTMLElement, term: string): Range[] {
  const ranges: Range[] = []
  if (!term) return ranges
  const pattern = new RegExp(
    term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'),
    'giu'
  )
  for (const element of root.querySelectorAll('[data-find]')) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    const nodes: { node: Node; start: number; end: number }[] = []
    let value = ''
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement?.closest('[data-find-ignore]')) continue
      const start = value.length
      value += node.textContent
      nodes.push({ node, start, end: value.length })
    }
    let cursor = 0
    for (const match of value.matchAll(pattern)) {
      const start = match.index
      const end = start + match[0].length
      while (nodes[cursor].end <= start) cursor++
      const range = new Range()
      range.setStart(nodes[cursor].node, start - nodes[cursor].start)
      while (nodes[cursor].end < end) cursor++
      range.setEnd(nodes[cursor].node, end - nodes[cursor].start)
      ranges.push(range)
    }
  }
  return ranges
}

export function FindBar({
  viewport,
  active,
  revision,
  drawer
}: {
  viewport: RefObject<HTMLDivElement | null>
  active: boolean
  revision: string
  drawer: boolean
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const status = useRef<HTMLOutputElement>(null)
  const matches = useRef<Range[]>([])
  const index = useRef(0)
  const lastQuery = useRef<string | undefined>(undefined)
  function close(): void {
    setOpen(false)
    trigger.current?.focus()
  }
  useEffect(() => {
    if (!active) return
    function keyboard(e: KeyboardEvent): void {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        setOpen(true)
        input.current?.select()
      }
      if (open && e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        close()
      }
    }
    document.addEventListener('keydown', keyboard, true)
    return () => document.removeEventListener('keydown', keyboard, true)
  }, [active, open])
  const select = useCallback((delta: number, navigate = true): void => {
    const list = matches.current
    index.current = list.length ? (index.current + delta + list.length) % list.length : 0
    if (status.current)
      status.current.textContent = list.length ? index.current + 1 + ' / ' + list.length : '0 / 0'
    const range = list[index.current]
    const box = range?.startContainer.parentElement?.closest(
      '[data-slot=message-scroller-viewport]'
    )
    if (!range || !box) return
    CSS.highlights.set('current-match', new Highlight(range))
    if (!navigate) return
    const parent = range.startContainer.parentElement
    parent?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const rect = range.getBoundingClientRect()
    const line = parent?.closest('pre')
    if (line) {
      const boundary = line.getBoundingClientRect()
      if (rect.left < boundary.left || rect.right > boundary.right)
        line.scrollBy({ left: rect.left - boundary.left - 16 })
    }
    const area = box.getBoundingClientRect()
    if (rect.top < area.top + 40 || rect.bottom > area.bottom)
      box.scrollBy({ top: rect.top - area.top - area.height / 2 })
  }, [])
  useLayoutEffect(() => {
    const root = viewport.current
    if (!open || !active || !root) return
    const term = query.trim()
    const update = (navigate: boolean): void => {
      matches.current = findRanges(root, term)
      if (index.current >= matches.current.length) index.current = 0
      const all = new Highlight()
      for (const range of matches.current) all.add(range)
      CSS.highlights.set('session-matches', all)
      CSS.highlights.delete('current-match')
      select(0, navigate)
    }
    const changed = lastQuery.current !== term
    if (changed) index.current = 0
    lastQuery.current = term
    update(changed)
    const observer = new MutationObserver(() => update(false))
    if (term)
      for (const block of root.querySelectorAll('[data-slot=code-block-code]')) {
        observer.observe(block, { childList: true, subtree: true, characterData: true })
      }
    return () => {
      observer.disconnect()
      CSS.highlights.delete('session-matches')
      CSS.highlights.delete('current-match')
      matches.current = []
    }
  }, [open, active, query, revision, viewport, select])
  return (
    <div
      className={
        'absolute top-3 z-10 flex max-w-[90%] items-center gap-1 ' +
        (drawer ? 'right-3' : 'right-14')
      }
    >
      <Button
        ref={trigger}
        aria-label="查找"
        title="查找"
        variant="outline"
        size="icon-sm"
        onClick={() => setOpen(!open)}
      >
        <Search />
      </Button>
      {open && (
        <div className="flex min-w-0 items-center gap-1 rounded-lg border bg-popover p-1 shadow-sm">
          <Input
            autoFocus
            ref={input}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onPaste={(e) => {
              const text = e.clipboardData.getData('text/plain')
              if (!/[\r\n]/.test(text)) return
              e.preventDefault()
              const field = e.currentTarget
              field.setRangeText(
                text.replace(/\s+/g, ' '),
                field.selectionStart ?? 0,
                field.selectionEnd ?? 0,
                'end'
              )
              setQuery(field.value)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') select(e.shiftKey ? -1 : 1)
            }}
            aria-label="查找当前对话"
            className="w-44 min-w-0"
          />
          <output
            ref={status}
            role="status"
            className="shrink-0 px-1 text-xs text-muted-foreground tabular-nums"
          />
          <ButtonGroup>
            <Button
              aria-label="上一个匹配项"
              size="icon-xs"
              variant="ghost"
              onClick={() => select(-1)}
            >
              <ChevronUp />
            </Button>
            <Button
              aria-label="下一个匹配项"
              size="icon-xs"
              variant="ghost"
              onClick={() => select(1)}
            >
              <ChevronDown />
            </Button>
          </ButtonGroup>
          <Button aria-label="关闭查找" size="icon-xs" variant="ghost" onClick={close}>
            <X />
          </Button>
        </div>
      )}
    </div>
  )
}
