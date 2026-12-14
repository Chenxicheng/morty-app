import { useEffect, useState, type ReactNode } from 'react'

export function useHighlightedCode(value: string, language: string): ReactNode {
  const [loaded, setLoaded] = useState<{ value: string; language: string; content: ReactNode }>()
  useEffect(() => {
    if (!language || !value) return
    let active = true
    import('@/lib/highlighter')
      .then(({ highlightCode }) => highlightCode(value, language))
      .then(
        (content) => {
          if (active) setLoaded({ value, language, content })
        },
        () => {
          if (active) setLoaded({ value, language, content: value })
        }
      )
    return () => {
      active = false
    }
  }, [value, language])
  return loaded?.value === value && loaded.language === language ? loaded.content : value
}
