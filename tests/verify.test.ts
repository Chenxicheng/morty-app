import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { plan as selectChecks, snapshotTargets } from './support/verify-plan.mts'

const cli = resolve('tests/support/verify.mts')
const roots: string[] = []
afterEach(() => {
  for (const path of roots.splice(0)) rmSync(path, { recursive: true, force: true })
})

function repository(): {
  cwd: string
  git: (...args: string[]) => void
  write: (name: string, text?: string) => void
  plan: (...args: string[]) => string
} {
  const cwd = mkdtempSync(join(tmpdir(), 'morty-verify-'))
  roots.push(cwd)
  const git = (...args: string[]): void => {
    execFileSync(
      'git',
      [
        '-c',
        'core.hooksPath=' + join(cwd, '.git', 'no-hooks'),
        '-c',
        'user.name=fixture',
        '-c',
        'user.email=fixture@example.invalid',
        '-c',
        'commit.gpgSign=false',
        ...args
      ],
      { cwd }
    )
  }
  const write = (name: string, text = 'example'): void => {
    const path = join(cwd, name)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, text)
  }
  const plan = (...args: string[]): string =>
    execFileSync(process.execPath, ['--experimental-strip-types', cli, '--plan', ...args], {
      cwd,
      encoding: 'utf8'
    })
  git('init', '--quiet')
  return { cwd, git, write, plan }
}

it('plans only documentation checks for staged and untracked markdown', () => {
  const { git, write, plan } = repository()
  write('README.md')
  git('add', 'README.md')
  write('docs/带 空格.md')
  const output = plan()
  expect(output).toContain('docs:check')
  expect(output).not.toMatch(/typecheck|smoke|pnpm check|vitest/)
})

it('combines staged reports, edited tests and untracked docs without starting Electron', () => {
  const { git, write, plan } = repository()
  const test = 'tests/sessions/report.test.ts'
  write(test)
  git('add', test)
  git('commit', '-qm', 'fixture')
  expect(plan()).toContain('SKIP')
  write(test, 'changed')
  write('src/features/sessions/main/report.ts')
  git('add', 'src')
  write('docs/说明.md')
  const result = plan()
  expect(result).toContain('docs:check')
  expect(result).toContain('--parallel')
  expect(result).toContain('node|tests')
  expect(result).toContain('vitest run tests/sessions')
  expect(result).toContain('pnpm lint')
  expect(result).not.toMatch(/electron|smoke|typecheck:web|pnpm check/)
})

it('rebuilds once for UI changes and only launches affected isolated windows', () => {
  const session = 'src/features/sessions/renderer/session-row.tsx'
  const commands = selectChecks([session]).map((step) => step.args.join(' '))
  expect(commands).toEqual([
    'typecheck:web',
    'lint',
    'exec electron-vite build',
    'exec node tests/support/run-electron.mjs smoke tests/sessions/smoke.mts'
  ])
  const both = selectChecks([session, 'src/features/token-overview/renderer/usage-summary.tsx'])
  expect(both.filter((task) => task.label === 'build')).toHaveLength(1)
  expect(both.filter((task) => task.label === 'smoke')).toHaveLength(1)
  expect(both.at(-1)?.args).toContain('tests/token-overview/smoke.mts')
})

it('routes shared contracts, IPC and smoke-only work without duplicate builds', () => {
  const entry = 'tests/sessions/smoke.mts'
  const smoke = selectChecks([entry])
  expect(smoke.map((task) => task.label)).toEqual(['types/tests', 'lint', 'build', 'smoke'])
  expect(smoke.at(-1)?.args).toContain(entry)
  const shared = selectChecks([entry, 'src/features/usage/shared/api.ts', 'src/preload/index.ts'])
  const args = shared.flatMap((task) => task.args)
  expect(args).not.toContain('test:unit')
  for (const name of [
    'typecheck',
    'tests/sessions/smoke.mts',
    'tests/token-overview/smoke.mts',
    'build'
  ])
    expect(args.filter((arg) => arg === name)).toHaveLength(1)
})

it('summarizes successful checks, reports failures and stops before the next command', () => {
  const { cwd, write } = repository()
  write('README.md')
  const launcher = join(cwd, '.git', 'pnpm.cjs')
  const run = (): import('node:child_process').SpawnSyncReturns<string> =>
    spawnSync(process.execPath, ['--experimental-strip-types', cli], {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, npm_execpath: launcher }
    })
  write('.git/pnpm.cjs', "console.log('repetitive setup output')")
  const success = run()
  expect(success.status).toBe(0)
  expect(success.stdout).toContain('PASS')
  expect(success.stdout).not.toContain('repetitive setup output')
  write('src/main/index.ts')
  write('.git/pnpm.cjs', "console.error(process.argv[2], 'error: broken link');process.exitCode=3")
  const failure = run()
  expect(failure.status).toBe(3)
  expect(failure.stderr).toContain('broken link')
  expect(failure.stderr).not.toContain('typecheck')
  expect(failure.stdout).toBe('')
  const path = failure.stderr.match(/LOG +(.+\.log)/)?.[1]
  expect(path).toBeTruthy()
  if (path) {
    expect(readFileSync(path, 'utf8')).toContain('broken link')
    rmSync(path)
  }
})

it('includes both sides of a rename, supports committed changes and keeps unknown paths out of full regression', () => {
  const { git, write, plan } = repository()
  const provider = 'src/providers/aipro/files.ts'
  write(provider)
  git('add', provider)
  git('commit', '-qm', 'provider')
  write('src/features/sessions/main/report.ts')
  git('rm', '-q', provider)
  git('add', 'src')
  git('commit', '-qm', 'move')
  expect(plan('--base', 'HEAD~1')).toContain(
    'vitest run tests/providers/aipro tests/sessions tests/token-overview'
  )
  write('tool.config.js')
  expect(plan()).not.toMatch(/pnpm check|test:unit|smoke/)
  expect(plan('--full')).toContain('pnpm check')
  expect(plan('--full')).toContain('docs:check')
})

it('points UI changes at a scoped fixture inspection without starting the dev server', () => {
  const files = ['src/features/sessions/renderer/session-summary.tsx']
  expect(snapshotTargets(files)).toEqual(['[aria-label="会话摘要"]'])
  expect(selectChecks(files).flatMap((check) => check.args)).not.toContain('dev:fixture')
})

it('limits shared usage changes to business tests', () => {
  expect(selectChecks(['src/features/usage/main/scope.ts']).map((check) => check.args)).toEqual([
    ['exec', 'vitest', 'run', 'tests/providers/aipro', 'tests/sessions', 'tests/token-overview'],
    ['typecheck:node'],
    ['lint']
  ])
})

it('reports a bad base without a Node stack or an accidental green result', () => {
  const { cwd } = repository()
  const result = spawnSync(
    process.execPath,
    ['--experimental-strip-types', cli, '--plan', '--base', 'missing-base'],
    { cwd, encoding: 'utf8' }
  )
  expect(result.status).not.toBe(0)
  expect(result.stderr).toContain('missing-base')
  expect(result.stderr).not.toContain('node:internal')
  expect(result.stdout).not.toContain('SKIP')
})

it('covers session rendering data when only the AiPro history reader changes', () => {
  expect(selectChecks(['src/providers/aipro/history.ts']).map((step) => step.args)).toEqual([
    ['exec', 'vitest', 'run', 'tests/providers/aipro', 'tests/sessions'],
    ['typecheck:node'],
    ['lint']
  ])
})

it.each(['detail', 'display'])('scopes standalone %s logic to session tests and Node', (name) => {
  expect(
    selectChecks(['src/features/sessions/main/' + name + '.ts']).map((step) => step.args)
  ).toEqual([['exec', 'vitest', 'run', 'tests/sessions'], ['typecheck:node'], ['lint']])
})

it('keeps timed refresh out of ordinary overview changes', () => {
  const timer = 'tests/token-overview/refresh.mts'
  const quick = selectChecks(['src/features/token-overview/renderer/usage-ranking.tsx'])
  expect(quick.at(-1)?.args.slice(3)).toEqual(['smoke', 'tests/token-overview/smoke.mts'])
  expect(selectChecks([timer]).at(-1)?.args).toContain(timer)
  expect(selectChecks(['src/features/usage/renderer/use-usage.ts']).at(-1)?.args).toContain(timer)
  expect(selectChecks([], true).flatMap((step) => step.args)).toContain(timer)
})

it.each(['sessions', 'token-overview', 'aipro'])(
  'isolates %s from unrelated work in the same checkout',
  (feature) => {
    const { write, plan } = repository()
    write('package.json')
    write('tests/support/verify.mts')
    write('src/features/usage/renderer/use-usage.ts')
    const result = plan('--feature', feature)
    expect(result).toContain(
      'vitest run tests/' + (feature === 'aipro' ? 'providers/aipro' : feature)
    )
    expect(result).not.toMatch(/pnpm check|test:unit|test:mcp|refresh.mts|verify.test.ts/)
    for (const name of ['sessions', 'token-overview']) {
      expect(result.includes('tests/' + name + '/smoke.mts')).toBe(feature === name)
    }
  }
)
it('keeps session contracts local even when a tooling test changes', () => {
  const args = selectChecks([
    'src/features/sessions/shared/detail.ts',
    'tests/support/verify.mts'
  ]).flatMap((step) => step.args)
  expect(args).toContain('tests/sessions/smoke.mts')
  expect(args).toContain('tests/verify.test.ts')
  expect(args.join(' ')).not.toMatch(/test:unit|token-overview|test:smoke|refresh.mts/)
})

it('rejects unknown features and conflicting scopes before running checks', () => {
  const { cwd } = repository()
  for (const args of [
    ['--feature', 'typo'],
    ['--feature', 'sessions', '--full'],
    ['--feature', 'aipro', '--base', 'HEAD']
  ]) {
    const result = spawnSync(
      process.execPath,
      ['--experimental-strip-types', cli, '--plan', ...args],
      { cwd, encoding: 'utf8' }
    )
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('--feature')
    expect(result.stdout).toBe('')
  }
})
