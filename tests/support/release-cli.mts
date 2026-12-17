import { appendFileSync, openAsBlob, readFileSync } from 'node:fs'
import { z } from 'zod'
import {
  candidateRun,
  checkRuns,
  createManifest,
  transferInstallers,
  verifyInstaller
} from './release.mts'

async function request(url: string, file?: string): Promise<unknown> {
  const response = await fetch(url, {
    method: file ? 'POST' : 'GET',
    headers: {
      authorization: 'Bearer ' + process.env.GH_TOKEN,
      accept: 'application/vnd.github+json',
      ...(file ? { 'content-type': 'application/octet-stream' } : {})
    },
    body: file ? await openAsBlob(file) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(file ? 300000 : 15000)
  })
  if (!response.ok)
    throw new Error(
      'GitHub ' + (file ? 'upload' : 'read') + ' failed (HTTP ' + response.status + ')'
    )
  return response.json()
}

const [action, target] = process.argv.slice(2)
const repo = z
  .string()
  .regex(/^[\w.-]+\/[\w.-]+$/)
  .parse(process.env.GITHUB_REPOSITORY)
const sha = z
  .string()
  .regex(/^[a-f0-9]{40}$/)
  .parse(process.env.GITHUB_SHA)
const tag = z.string().parse(process.env.GITHUB_REF_NAME)

if (action === 'manifest' || action === 'verify-mac') {
  const { version } = z
    .object({ version: z.string() })
    .parse(JSON.parse(readFileSync('package.json', 'utf8')))
  if (action === 'verify-mac') {
    if (tag !== 'v' + version) throw new Error('Tag and package version differ')
    const file = verifyInstaller('dist', 'mac', version, sha)
    appendFileSync(z.string().parse(process.env.GITHUB_OUTPUT), 'name=' + file.name + '\n')
  } else {
    const isCandidate = process.env.GITHUB_REF_TYPE === 'branch' && target === 'mac'
    createManifest(
      'dist',
      z.enum(['mac', 'win']).parse(target),
      version,
      isCandidate ? 'v' + version : tag,
      sha
    )
  }
} else if (action === 'checks') {
  const base = 'https://api.github.com/repos/' + repo
  const branches = await request(base + '/commits/' + sha + '/branches-where-head')
    .then((data) =>
      z
        .array(z.object({ name: z.string() }))
        .parse(data)
        .map((b) => b.name)
    )
    .catch(() => [])
  const url = base + '/actions/runs?event=push&head_sha=' + sha + '&per_page=100'
  const plan = await checkRuns(repo, sha, branches, async () => {
    const result = await request(url)
    return z.object({ workflow_runs: z.array(z.unknown()) }).parse(result).workflow_runs
  })
  let macRun: number | undefined
  if (plan.codeRunId) {
    const result = await request(
      base + '/actions/runs/' + plan.codeRunId + '/artifacts?name=morty-mac-candidate'
    )
    macRun = candidateRun(result, plan.codeRunId, sha)
  }
  console.log('Verification for', sha, plan, 'Mac candidate:', macRun ?? 'build')
  appendFileSync(
    z.string().parse(process.env.GITHUB_OUTPUT),
    'code=' + plan.code + '\ndocs=' + plan.docs + '\nmac_run=' + (macRun ?? '') + '\n'
  )
} else if (action === 'transfer') {
  const id = z.coerce.number().int().positive()
  await transferInstallers(
    'artifacts',
    { repo, runId: id.parse(process.env.BUILD_RUN_ID), draftId: id.parse(process.env.DRAFT_ID) },
    request
  )
  console.log('Draft installers verified')
} else throw new Error('Unknown release step')
