import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { parse } from 'smol-toml'
import { z } from 'zod'

const server = z.object({
  enabled: z.literal(true).optional(),
  disabled_tools: z.array(z.string()).optional(),
  command: z.literal('pnpm'),
  args: z.tuple([
    z.literal('exec'),
    z.literal('chrome-devtools-mcp'),
    z.literal('--auto-connect'),
    z.literal('--user-data-dir=node_modules/.cache/morty-devtools'),
    z.literal('--no-performance-crux'),
    z.literal('--no-javascript-evaluation')
  ]),
  env: z.record(z.string(), z.string()),
  enabled_tools: z.array(z.string())
})
const config = z.object({ mcp_servers: z.object({ 'morty-devtools': server }) })
const text = z.object({ type: z.literal('text'), text: z.string() })

export function navigationServer(source: string): z.infer<typeof server> {
  const settings = config.parse(parse(source)).mcp_servers['morty-devtools']
  for (const name of ['list_pages', 'take_snapshot']) {
    assert.ok(
      settings.enabled_tools.includes(name) && !settings.disabled_tools?.includes(name),
      'Missing MCP tool: ' + name
    )
  }
  return settings
}

export async function checkNavigation(url: string): Promise<void> {
  const settings = navigationServer(await readFile('.codex/config.toml', 'utf8'))
  const client = new Client({ name: 'morty-smoke', version: '1' })
  async function call(name: string, args: Record<string, unknown>): Promise<string> {
    const result = await client.callTool({ name, arguments: args })
    assert.ok(!result.isError, 'Failed MCP tool: ' + name)
    return text
      .array()
      .parse(result.content)
      .map((part) => part.text)
      .join('\n')
  }
  try {
    await client.connect(new StdioClientTransport({ ...settings, stderr: 'ignore' }))
    const pages = await call('list_pages', {})
    const targets = [...pages.matchAll(/^(\d+): (.*)$/gm)]
    assert.equal(targets.length, 1, 'Expected one MCP target')
    assert.ok(targets[0][2].includes('morty (' + url + ')'), 'Unexpected MCP target')
    const nav = await call('take_snapshot', {
      pageId: Number(targets[0][1]),
      selector: '[aria-label="主导航"]'
    })
    assert.ok(nav.includes('概览') && nav.includes('会话'), 'Missing navigation')
  } finally {
    await client.close()
  }
}
