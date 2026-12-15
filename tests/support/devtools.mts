import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'

const endpoint = z
  .string()
  .regex(/^([1-9]\d{0,4})\r?\n\/devtools\/browser\/[a-f0-9-]+$/i)
  .refine((value) => Number.parseInt(value, 10) <= 65535)
const targets = z.array(z.object({ id: z.string(), type: z.string(), url: z.string() }))

export async function exposeDevTools(
  home: string,
  dir: string,
  id: string,
  url: string
): Promise<void> {
  const name = 'DevToolsActivePort'
  const descriptor = endpoint.parse((await readFile(join(home, name), 'utf8')).trim())
  const port = Number.parseInt(descriptor, 10)
  const response = await fetch('http://127.0.0.1:' + port + '/json/list', {
    redirect: 'error',
    signal: AbortSignal.timeout(3000)
  })
  if (!response.ok) throw new Error('DevTools discovery failed')
  const pages = targets.parse(await response.json()).filter((t) => t.type === 'page')
  if (pages.length !== 1 || pages[0].id !== id || pages[0].url !== url)
    throw new Error('Unexpected Electron target')
  await writeFile(join(dir, name), descriptor, { mode: 0o600 })
  console.log('Morty DevTools ready on 127.0.0.1:' + port)
}
