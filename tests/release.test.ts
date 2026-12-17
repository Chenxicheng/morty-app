import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it, expect, afterEach } from 'vitest'
import {
  candidateRun,
  checkPlan,
  checkRuns,
  createManifest,
  prepareUpload,
  verifyInstaller,
  transferInstallers
} from './support/release.mts'

const repo = 'owner/morty'
const sha = 'a'.repeat(40)
const tag = 'v0.2.0'
const branches = ['feature']
const run = {
  head_sha: sha,
  head_branch: 'feature',
  repository: { full_name: repo },
  head_repository: { full_name: repo },
  event: 'push',
  status: 'completed',
  conclusion: 'success',
  path: '.github/workflows/code.yml'
}
it('requires both checks for an unseen tag and reuses matching branch checks independently', () => {
  expect(checkPlan([], repo, sha, branches)).toEqual({ code: 'run', docs: 'run' })
  expect(checkPlan([run], repo, sha, branches)).toEqual({ code: 'reuse', docs: 'run' })
  expect(
    checkPlan([run, { ...run, path: '.github/workflows/docs.yml' }], repo, sha, branches)
  ).toEqual({
    code: 'reuse',
    docs: 'reuse'
  })
})
it.each([
  { event: 'pull_request' },
  { head_sha: sha.slice(0, 7) },
  { head_repository: { full_name: 'fork/morty' } },
  { repository: { full_name: 'other/morty' } },
  { path: '.github/workflows/other.yml' },
  { conclusion: 'failure' },
  { head_branch: tag },
  { head_branch: 'nightly' }
])('refuses unrelated results %j', (change) => {
  expect(checkPlan([{ ...run, ...change }], repo, sha, branches).code).toBe('run')
})
it('waits for an active check on a simultaneous branch push', () => {
  expect(
    checkPlan([{ ...run, status: 'in_progress', conclusion: null }], repo, sha, branches).code
  ).toBe('wait')
})

const workspaces: string[] = []
afterEach(() => {
  for (const dir of workspaces.splice(0)) rmSync(dir, { recursive: true, force: true })
})
const version = '0.2.0'
const release = { id: 33, tag_name: tag, target_commitish: sha, draft: true, assets: [] }
const build = { ...run, id: 22, path: '.github/workflows/release-build.yml', head_branch: tag }
const identity = { repo, runId: 22, draftId: 33 }
function artifacts(): string {
  const dir = mkdtempSync(join(tmpdir(), 'morty-artifacts-'))
  workspaces.push(dir)
  for (const platform of ['mac', 'win'] as const) {
    const target = join(dir, 'morty-' + platform)
    mkdirSync(target)
    writeFileSync(
      join(target, platform === 'mac' ? 'morty-0.2.0-arm64.dmg' : 'morty-0.2.0-x64-setup.exe'),
      'test-' + platform
    )
    createManifest(target, platform, version, tag, sha)
  }
  return dir
}
it('uploads only missing verified installers and accepts an identical rerun', () => {
  const dir = artifacts()
  const missing = prepareUpload(dir, identity, build, release, sha)
  expect(missing.map((f) => f.name)).toEqual(['morty-0.2.0-arm64.dmg', 'morty-0.2.0-x64-setup.exe'])
  const assets = missing.map((f) => ({ name: f.name, state: 'uploaded', digest: f.digest }))
  expect(prepareUpload(dir, identity, build, { ...release, assets: [assets[1]] }, sha)).toEqual([
    missing[0]
  ])
  expect(prepareUpload(dir, identity, build, { ...release, assets }, sha)).toEqual([])
  expect(() =>
    prepareUpload(
      dir,
      identity,
      build,
      { ...release, assets: [{ ...assets[1], digest: 'sha256:wrong' }] },
      sha
    )
  ).toThrow(/conflict/)
})

it('rejects a different tag commit, wrong draft, published release and unrelated workflow', () => {
  const dir = artifacts()
  for (const draft of [
    { ...release, id: 34 },
    { ...release, draft: false },
    { ...release, tag_name: 'v0.3.0' },
    { ...release, target_commitish: 'main' }
  ]) {
    expect(() => prepareUpload(dir, identity, build, draft, sha)).toThrow()
  }
  for (const change of [
    { id: 42 },
    { event: 'workflow_dispatch' },
    { head_repository: { full_name: 'another/morty' } },
    { path: '.github/workflows/code.yml' },
    { conclusion: 'failure' }
  ]) {
    expect(() => prepareUpload(dir, identity, { ...build, ...change }, release, sha)).toThrow()
  }
  expect(() => prepareUpload(dir, identity, build, release, 'b'.repeat(40))).toThrow()
  expect(() => createManifest(dir, 'mac', version, 'v0.4.0', sha)).toThrow(/version/)
})
it('refuses tampered files or an installer manifest from a different commit before transfer', () => {
  const dir = artifacts()
  const win = join(dir, 'morty-win')
  createManifest(win, 'win', version, tag, 'b'.repeat(40))
  expect(() => prepareUpload(dir, identity, build, release, sha)).toThrow(/manifest/)
  createManifest(win, 'win', version, tag, sha)
  writeFileSync(join(win, 'morty-0.2.0-x64-setup.exe'), 'wrong')
  expect(() => prepareUpload(dir, identity, build, release, sha)).toThrow(/manifest/)
})
it('waits briefly for matching checks, then fails closed to a local workflow run', async () => {
  expect(await checkRuns(repo, sha, branches, async () => [{}])).toEqual({
    code: 'run',
    docs: 'run'
  })
  let polls = 0
  const active = { ...run, status: 'in_progress', conclusion: null }
  expect(
    await checkRuns(repo, sha, branches, async () => (++polls === 1 ? [active] : [run]), 0, 2)
  ).toEqual({ code: 'reuse', docs: 'run' })
  expect(await checkRuns(repo, sha, branches, async () => [active], 0, 2)).toEqual({
    code: 'run',
    docs: 'run'
  })
  expect(
    await checkRuns(
      repo,
      sha,
      branches,
      async () => {
        throw new Error('unavailable')
      },
      0,
      1
    )
  ).toEqual({ code: 'run', docs: 'run' })
})

type UploadedAsset = { name: string; state: string; digest: string }

function transferFixture(): {
  dir: string
  draft: { draft: boolean; assets: UploadedAsset[] }
  uploaded: string[]
  request: (path: string, file?: string) => Promise<unknown>
} {
  const dir = artifacts()
  const uploaded: string[] = []
  const assets: UploadedAsset[] = []
  const draft = { ...release, assets }
  const pending = prepareUpload(dir, identity, build, draft, sha)
  const request = async (path: string, file?: string): Promise<unknown> => {
    if (path.endsWith('/actions/runs/22')) return build
    if (path.endsWith('/releases/33')) return draft
    if (path.endsWith('/commits/refs/tags/v0.2.0')) return { sha }
    if (!file) throw new Error('Unexpected read')
    const asset = pending.find((f) => file.endsWith(f.name))!
    expect(path).toBe(
      'https://uploads.github.com/repos/owner/morty/releases/33/assets?name=' + asset.name
    )
    uploaded.push(asset.name)
    assets.push({ name: asset.name, state: 'uploaded', digest: asset.digest })
    return assets.at(-1)
  }
  return { dir, draft, uploaded, request }
}

it('transfers to the authorized draft only and rechecks server digests on retry', async () => {
  const {
    dir,
    draft: { assets },
    uploaded,
    request
  } = transferFixture()
  await transferInstallers(dir, identity, request)
  await transferInstallers(dir, identity, request)
  expect(assets.map((a) => a.name)).toEqual(uploaded)
  expect(uploaded).toHaveLength(2)
  assets.pop()
  await expect(
    transferInstallers(dir, identity, async (path, file) => (file ? {} : request(path)))
  ).rejects.toThrow(/incomplete/)
})

it('stops before the next upload if the draft is published during transfer', async () => {
  const { dir, draft, uploaded, request } = transferFixture()
  await expect(
    transferInstallers(dir, identity, async (path, file) => {
      const result = await request(path, file)
      if (file) draft.draft = false
      return result
    })
  ).rejects.toThrow()
  expect(uploaded).toHaveLength(1)
})

it('selects the successful code run for this branch SHA, even when docs are still pending', async () => {
  const runs = [
    { ...run, id: 7, head_sha: 'b'.repeat(40) },
    { ...run, id: 8, conclusion: 'failure' },
    { ...run, id: 9, head_branch: tag },
    { ...run, id: 10, path: '.github/workflows/docs.yml', status: 'queued', conclusion: null },
    { ...run, id: 11 }
  ]
  expect(await checkRuns(repo, sha, branches, async () => runs, 0, 1)).toEqual({
    code: 'reuse',
    docs: 'run',
    codeRunId: 11
  })
})

it('falls back for missing or expired DMGs and refuses a mismatched source', () => {
  const candidate = {
    name: 'morty-mac-candidate',
    expired: false,
    workflow_run: { id: 11, head_sha: sha }
  }
  expect(candidateRun({ artifacts: [candidate] }, 11, sha)).toBe(11)
  expect(candidateRun({ artifacts: [] }, 11, sha)).toBeUndefined()
  expect(candidateRun({ artifacts: [{ ...candidate, expired: true }] }, 11, sha)).toBeUndefined()
  expect(() => candidateRun({ artifacts: [candidate] }, 12, sha)).toThrow()
  expect(() => candidateRun({ artifacts: [candidate] }, 11, 'b'.repeat(40))).toThrow()
  expect(() =>
    candidateRun({ artifacts: [{ ...candidate, name: 'unrelated' }] }, 11, sha)
  ).toThrow()
})

it('checks the candidate version, SHA, name and bytes before promoting the DMG', () => {
  const mac = join(artifacts(), 'morty-mac')
  const name = 'morty-0.2.0-arm64.dmg'
  expect(verifyInstaller(mac, 'mac', version, sha).name).toBe(name)
  expect(() => verifyInstaller(mac, 'mac', version, 'b'.repeat(40))).toThrow(/manifest/)
  expect(() => verifyInstaller(mac, 'mac', '0.3.0', sha)).toThrow(/manifest/)
  writeFileSync(join(mac, name), 'changed')
  expect(() => verifyInstaller(mac, 'mac', version, sha)).toThrow(/manifest/)
})
