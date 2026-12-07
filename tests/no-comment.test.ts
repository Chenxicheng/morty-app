import { ESLint } from 'eslint'
import { expect, it } from 'vitest'

const eslint = new ESLint()

it.each([
  ['src/example.ts', 'export const value = 1 // ordinary', 1],
  ['src/example.tsx', 'export const view = <div>{/* ordinary */}</div>', 1],
  ['tests/example.mjs', '/* ordinary */', 1],
  ['src/example.css', 'a { /* ordinary */ color: red }', 1],
  ['src/example.html', '<!-- ordinary -->', 1],
  ['src/example.ts', 'export const url = "https://example.com"', 0],
  ['src/example.css', 'a::after { content: "/* text */" }', 0],
  ['src/example.d.ts', '/// <reference types="vite/client" />', 0],
  ['src/example.d.ts', '/// ordinary', 1]
])('checks %s containing %s', async (filePath, text, count) => {
  const [result] = await eslint.lintText(text, { filePath })
  expect(result.fatalErrorCount).toBe(0)
  expect(result.messages.filter((message) => message.ruleId === 'project/no-comment')).toHaveLength(
    count
  )
})
