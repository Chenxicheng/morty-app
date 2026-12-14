import * as React from 'react'
import { createHighlighterCore, type HighlighterCore } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'

const languages = {
  java: () => import('shiki/langs/java.mjs'),
  xml: () => import('shiki/langs/xml.mjs'),
  bash: () => import('shiki/langs/shellscript.mjs'),
  css: () => import('shiki/langs/css.mjs'),
  diff: () => import('shiki/langs/diff.mjs'),
  html: () => import('shiki/langs/html.mjs'),
  javascript: () => import('shiki/langs/javascript.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  jsx: () => import('shiki/langs/jsx.mjs'),
  markdown: () => import('shiki/langs/markdown.mjs'),
  python: () => import('shiki/langs/python.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  tsx: () => import('shiki/langs/tsx.mjs'),
  typescript: () => import('shiki/langs/typescript.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs')
}

const aliases: Record<string, keyof typeof languages> = {
  js: 'javascript',
  md: 'markdown',
  py: 'python',
  sh: 'bash',
  shell: 'bash',
  shellscript: 'bash',
  ts: 'typescript',
  yml: 'yaml',
  zsh: 'bash'
}

let highlighter: Promise<HighlighterCore> | undefined

function getHighlighter(): Promise<HighlighterCore> {
  highlighter ??= createHighlighterCore({
    themes: [
      import('shiki/themes/github-light-high-contrast.mjs'),
      import('shiki/themes/github-dark-default.mjs')
    ],
    langs: [],
    engine: createJavaScriptRegexEngine({ forgiving: true })
  })

  return highlighter
}

export async function highlightCode(code: string, language: string): Promise<React.ReactNode> {
  const alias = language.toLowerCase()
  const lang = Object.hasOwn(aliases, alias) ? aliases[alias] : alias
  if (!Object.hasOwn(languages, lang)) return code
  const engine = await getHighlighter()
  if (!engine.getLoadedLanguages().includes(lang))
    await engine.loadLanguage(languages[lang as keyof typeof languages])
  const { tokens } = engine.codeToTokens(code, {
    lang,
    themes: { light: 'github-light-high-contrast', dark: 'github-dark-default' },
    defaultColor: false,
    colorReplacements: {
      '#a0111f': '#6639ba',
      '#ff7b72': '#c7a4ff',
      '#032563': '#096336',
      '#a5d6ff': '#9bd9a5'
    }
  })
  return tokens.map((line, i) => (
    <React.Fragment key={i}>
      {i > 0 ? '\n' : ''}
      {line.map((token, j) => (
        <span
          key={j}
          style={token.htmlStyle as React.CSSProperties}
          className="text-(--shiki-light) dark:text-(--shiki-dark)"
        >
          {token.content}
        </span>
      ))}
    </React.Fragment>
  ))
}
