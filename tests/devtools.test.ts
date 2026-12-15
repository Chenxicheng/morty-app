import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, it, vi } from 'vitest'
import { exposeDevTools } from './support/devtools.mts'

it('publishes only the verified Electron endpoint and rejects malformed ports before discovery', async () => {
  const root = await mkdtemp(join(tmpdir(), 'morty-endpoint-'))
  const dest = join(root, 'verified')
  const name = 'DevToolsActivePort'
  const url = 'http://localhost:5173/'
  const target = { id: 'morty-window', type: 'page', url }
  const descriptor = '53321\n/devtools/browser/f1b1ae10-1ffa-42e9-87ed-c996e5e4833b'
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  const publish = (): Promise<void> => exposeDevTools(root, dest, target.id, url)
  try {
    await mkdir(dest)
    await writeFile(join(root, name), '9222\n/devtools/browser/abc?invalid')
    await expect(publish()).rejects.toThrow()
    expect(request).not.toHaveBeenCalled()
    await writeFile(join(root, name), descriptor)
    for (const list of [
      [{ ...target, id: 'other' }],
      [{ ...target, url: url + 'other' }],
      [{ ...target, type: 'worker' }],
      [target, { ...target, id: 'extra' }]
    ]) {
      request.mockResolvedValueOnce(Response.json(list))
      await expect(publish()).rejects.toThrow('Unexpected Electron target')
      await expect(readFile(join(dest, name))).rejects.toMatchObject({ code: 'ENOENT' })
    }
    request.mockResolvedValueOnce(Response.json([target]))
    await publish()
    expect(request).toHaveBeenCalledWith('http://127.0.0.1:53321/json/list', expect.anything())
    expect(await readFile(join(dest, name), 'utf8')).toBe(descriptor)
  } finally {
    vi.unstubAllGlobals()
    await rm(root, { recursive: true, force: true })
  }
})
