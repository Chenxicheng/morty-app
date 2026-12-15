import { z } from 'zod'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const origin = z.object({ full_name: z.string() })
const workflow = z.object({
  head_sha: z.string(),
  head_branch: z.string().nullable(),
  repository: origin,
  head_repository: origin.nullable(),
  event: z.string(),
  status: z.string(),
  conclusion: z.string().nullable(),
  path: z.string()
})
type Decision = 'reuse' | 'wait' | 'run'

export function checkPlan(
  runs: unknown,
  repo: string,
  sha: string,
  branches: string[]
): Record<'code' | 'docs', Decision> {
  const candidates = workflow
    .array()
    .catch([])
    .parse(runs)
    .filter(
      (r) =>
        r.repository.full_name === repo &&
        r.head_repository?.full_name === repo &&
        r.event === 'push' &&
        r.head_sha === sha &&
        r.head_branch &&
        branches.includes(r.head_branch)
    )
  function decide(name: string): Decision {
    const matching = candidates.filter((r) => r.path === '.github/workflows/' + name + '.yml')
    if (matching.some((r) => r.status === 'completed' && r.conclusion === 'success')) return 'reuse'
    return matching.some((r) => r.status !== 'completed') ? 'wait' : 'run'
  }
  return { code: decide('code'), docs: decide('docs') }
}

const suffix = { mac: 'arm64.dmg', win: 'x64-setup.exe' }
const versionSchema = z.string().regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/)
const shaSchema = z.string().regex(/^[a-f0-9]{40}$/)
const manifest = z.object({
  version: versionSchema,
  sha: shaSchema,
  name: z.string(),
  digest: z.string().regex(/^sha256:[0-9a-f]{64}$/)
})
const releaseAsset = z.object({ name: z.string(), state: z.string(), digest: z.string().nullish() })
type Installer = z.infer<typeof manifest>
type Platform = keyof typeof suffix
export type Transfer = { repo: string; runId: number; draftId: number }

function installer(dir: string, target: Platform, version: string, sha: string): Installer {
  const name = 'morty-' + version + '-' + suffix[target]
  const bytes = readFileSync(join(dir, name))
  if (!bytes.length) throw new Error('Empty installer: ' + name)
  return {
    version,
    sha,
    name,
    digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex')
  }
}
export function createManifest(
  dir: string,
  target: Platform,
  version: string,
  tag: string,
  sha: string
): void {
  if (tag !== 'v' + versionSchema.parse(version)) throw new Error('Tag and package version differ')
  const info = installer(dir, target, version, shaSchema.parse(sha))
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(info) + '\n')
}

export function prepareUpload(
  dir: string,
  { repo, runId, draftId }: Transfer,
  run: unknown,
  draft: unknown,
  commit: string
): Installer[] {
  const sha = shaSchema.parse(commit)
  const build = workflow
    .extend({
      id: z.literal(runId),
      path: z.literal('.github/workflows/release-build.yml'),
      event: z.literal('push'),
      status: z.literal('completed'),
      conclusion: z.literal('success'),
      head_sha: z.literal(sha),
      head_branch: z.string()
    })
    .parse(run)
  if (build.repository.full_name !== repo || build.head_repository?.full_name !== repo)
    throw new Error('Wrong source repository')
  const release = z
    .object({
      id: z.literal(draftId),
      draft: z.literal(true),
      tag_name: z.literal(build.head_branch),
      target_commitish: z.literal(sha),
      assets: releaseAsset.array()
    })
    .parse(draft)
  const version = versionSchema.parse(release.tag_name.slice(1))
  if (release.tag_name !== 'v' + version) throw new Error('Invalid version tag')
  const pending: Installer[] = []
  for (const target of ['mac', 'win'] as const) {
    const folder = join(dir, 'morty-' + target)
    const expected = manifest.parse(JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')))
    const file = installer(folder, target, version, sha)
    if (
      expected.name !== file.name ||
      expected.sha !== sha ||
      expected.version !== version ||
      expected.digest !== file.digest
    )
      throw new Error('Installer does not match manifest: ' + file.name)
    const existing = release.assets.find((a) => a.name === file.name)
    if (!existing) pending.push(file)
    else if (existing.state !== 'uploaded' || existing.digest !== file.digest)
      throw new Error('Release asset conflict: ' + file.name)
  }
  return pending
}

export async function checkRuns(
  repo: string,
  sha: string,
  branches: string[],
  list: () => Promise<unknown>,
  interval = 10000,
  attempts = 13
): Promise<Record<'code' | 'docs', Decision>> {
  for (let i = 0; i < attempts; i++) {
    const runs = await list().catch(() => [])
    const status = checkPlan(runs, repo, sha, branches)
    if (i + 1 === attempts || (status.code !== 'wait' && status.docs !== 'wait')) {
      return {
        code: status.code === 'reuse' ? 'reuse' : 'run',
        docs: status.docs === 'reuse' ? 'reuse' : 'run'
      }
    }
    await delay(interval)
  }
  return { code: 'run', docs: 'run' }
}

export async function transferInstallers(
  dir: string,
  identity: Transfer,
  request: (url: string, file?: string) => Promise<unknown>
): Promise<void> {
  const base = 'https://api.github.com/repos/' + identity.repo
  const run = await request(base + '/actions/runs/' + identity.runId)
  const tag = z
    .object({ head_branch: z.string().regex(/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/) })
    .parse(run).head_branch
  const release = base + '/releases/' + identity.draftId
  async function pending(): Promise<Installer[]> {
    const commit = z
      .object({ sha: shaSchema })
      .parse(await request(base + '/commits/refs/tags/' + tag))
    return prepareUpload(dir, identity, run, await request(release), commit.sha)
  }
  let missing = await pending()
  while (missing.length) {
    const [file] = missing
    const platform = file.name.endsWith('.dmg') ? 'mac' : 'win'
    const url =
      'https://uploads.github.com/repos/' +
      identity.repo +
      '/releases/' +
      identity.draftId +
      '/assets?name=' +
      encodeURIComponent(file.name)
    await request(url, join(dir, 'morty-' + platform, file.name))
    const remaining = await pending()
    if (remaining.length >= missing.length || remaining.some((item) => item.name === file.name))
      throw new Error('Release upload incomplete')
    missing = remaining
  }
}
