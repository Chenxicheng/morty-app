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
  expect(result).toContain('typecheck:node')
  expect(result).toContain('typecheck:tests')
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
  for (const name of ['test:unit', 'typecheck:node', 'typecheck:web', 'test:smoke', 'build'])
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

it('includes both sides of a rename, supports committed changes and falls back for unknown paths', () => {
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
  expect(plan()).toContain('pnpm check')
  expect(plan('--full')).toContain('docs:check')
})

it('points UI changes at a scoped fixture inspection without starting the dev server', () => {
  const files = ['src/features/sessions/renderer/session-summary.tsx']
  expect(snapshotTargets(files)).toEqual(['[aria-label="会话摘要"]'])
  expect(selectChecks(files).flatMap((check) => check.args)).not.toContain('dev:fixture')
})

it('widens shared usage logic to all unit tests without starting a window', () => {
  expect(selectChecks(['src/features/usage/main/scope.ts']).map((check) => check.args)).toEqual([
    ['test:unit'],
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
    ['exec', 'vitest', 'run', 'tests/providers/aipro', 'tests/sessions', 'tests/token-overview'],
    ['typecheck:node'],
    ['lint']
  ])
})

it.each(['detail', 'display'])('scopes standalone %s logic to session tests and Node', (name) => {
  expect(
    selectChecks(['src/features/sessions/main/' + name + '.ts']).map((step) => step.args)
  ).toEqual([['exec', 'vitest', 'run', 'tests/sessions'], ['typecheck:node'], ['lint']])
})

it('suggests scoped inspection targets for the session view and its overlays', () => {
  const targets = (name: string): string[] =>
    snapshotTargets(['src/features/sessions/renderer/' + name + '.tsx'])
  expect(targets('reply')).toEqual(['[aria-label="主会话"]'])
  expect(targets('find-bar')).toEqual(['[aria-label="查找当前对话"]'])
  expect(targets('conversation')).toEqual(['[aria-label="主会话"]', '[aria-label="子任务对话"]'])
  expect(targets('steps')).toEqual(['[data-slot="trace"]'])
  expect(targets('detail-page')).toEqual(['[aria-label="会话详情"]'])
  expect(targets('unknown')).toEqual(['main'])
})
