import { open, readdir, realpath, lstat, type FileHandle } from 'node:fs/promises'
import { join } from 'node:path'

export class InvalidUsagePath extends Error {}
export class MissingSessions extends Error {}
export type Files<T> = Map<string, { stamp: string; value: T }>

export async function readFile<T>(
  path: string,
  previous: Files<T>,
  parse: (handle: FileHandle, path: string) => Promise<T>
): Promise<{ stamp: string; value: T }> {
  const info = await lstat(path, { bigint: true })
  const stamp = [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join('/')
  const cached = previous.get(path)
  if (cached?.stamp === stamp) return cached
  const handle = await open(path, 'r')
  try {
    const actual = await handle.stat({ bigint: true })
    if (
      !actual.isFile() ||
      info.ino !== actual.ino ||
      info.dev !== actual.dev ||
      (await realpath(path)) !== path
    )
      throw new InvalidUsagePath('verify opened file')
    return { stamp, value: await parse(handle, path) }
  } finally {
    await handle.close()
  }
}

export async function readTree<T>(
  root: string,
  extension: '.jsonl' | '.json',
  previous: Files<T>,
  parse: (handle: FileHandle, path: string) => Promise<T>
): Promise<Files<T>> {
  const next: Files<T> = new Map()
  const dirs = [root]
  while (dirs.length) {
    const directory = dirs.pop()!
    const canonical = await realpath(directory).catch((error: NodeJS.ErrnoException) => {
      if (directory === root && error.code === 'ENOENT') throw new MissingSessions()
      throw error
    })
    if (canonical !== directory) throw new InvalidUsagePath('resolve directory')
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) dirs.push(path)
      if (entry.isFile() && entry.name.endsWith(extension)) {
        next.set(path, await readFile(path, previous, parse))
      }
    }
  }
  return next
}
