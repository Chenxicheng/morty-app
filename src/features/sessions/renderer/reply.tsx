import { createContext, useContext } from 'react'
import { useHighlightedCode } from '@/hooks/use-highlighted-code'
import Markdown, { type Components, type ExtraProps } from 'react-markdown'
import gfm from 'remark-gfm'
import {
  CodeBlockCopyButton,
  CodeBlock,
  CodeBlockContent,
  CodeBlockTitle,
  CodeBlockHeader
} from '@/components/ui/code-block'

function FencedCode({ value, language }: { value: string; language: string }): React.JSX.Element {
  const code = useHighlightedCode(value, language)
  return (
    <CodeBlock className="rounded-xl border-border bg-muted dark:bg-muted">
      <CodeBlockHeader className="justify-between px-4 pt-2" data-find-ignore="">
        <CodeBlockTitle className="text-[13px] font-medium text-muted-foreground">
          {language || '纯文本'}
        </CodeBlockTitle>
        <CodeBlockCopyButton value={value} />
      </CodeBlockHeader>
      <CodeBlockContent className="px-4 pb-4 text-sm leading-[22px]">
        <span>{code}</span>
      </CodeBlockContent>
    </CodeBlock>
  )
}

const MarkdownSource = createContext('')

function MarkdownPre({
  node,
  children
}: React.ComponentProps<'pre'> & ExtraProps): React.JSX.Element {
  const markdown = useContext(MarkdownSource)
  const first = node?.children[0]
  if (first?.type !== 'element' || first.tagName !== 'code') return <pre>{children}</pre>
  const names = first.properties.className
  const language = Array.isArray(names) ? String(names[0]).replace(/^language-/, '') : ''
  const source = first.children[0]
  let value = source?.type === 'text' ? source.value : ''
  const raw = node?.position
    ? markdown.slice(node.position.start.offset, node.position.end.offset)
    : ''
  const fence = raw.match(/^(`{3,}|~{3,})[^\r\n]*(?:\r\n?|\n)/)
  if (fence) {
    const body = raw.slice(fence[0].length)
    const closing = body.match(/(?:^|(?<=[\n\r])) {0,3}(`{3,}|~{3,})[ \t]*$/)
    const literal = closing && closing[1].startsWith(fence[1]) ? body.slice(0, closing.index) : body
    if (
      literal.replace(/\r\n?/g, '\n').replace(/\n$/, '') ===
      value.replace(/\r\n?/g, '\n').replace(/\n$/, '')
    )
      value = literal
  }
  return <FencedCode value={value} language={language} />
}

const elements: Components = {
  a: ({ children, href }) => (
    <span>
      {children}
      {href && children !== href ? ' (' + href + ')' : ''}
    </span>
  ),
  img: ({ alt }) => <span>{alt || '图片'}</span>,
  table: ({ children }) => (
    <div className="max-w-full overflow-x-auto">
      <table className="w-full text-left text-sm [&_th]:border-b [&_th]:text-muted-foreground [&_th]:min-w-28 [&_td]:min-w-28 [&_th]:font-medium [&_td]:border-b [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
        {children}
      </table>
    </div>
  ),
  pre: MarkdownPre,
  code: ({ children }) => (
    <code className="rounded bg-muted px-1 py-0.5 font-mono text-[14px]">{children}</code>
  )
}
export function Reply({ text }: { text: string }): React.JSX.Element {
  return (
    <div
      data-find=""
      className="space-y-4 text-base leading-7 wrap-anywhere [&_h1]:text-xl [&_h2]:text-lg [&_:is(h1,h2,h3,h4,h5,h6)]:font-semibold [&_ol]:list-decimal [&_ul]:list-disc [&_ol]:pl-6 [&_ul]:pl-6 [&_li]:my-1 [&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground"
    >
      <MarkdownSource value={text}>
        <Markdown remarkPlugins={[gfm]} components={elements}>
          {text}
        </Markdown>
      </MarkdownSource>
    </div>
  )
}
