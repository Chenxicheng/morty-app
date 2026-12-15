import { existsSync } from 'node:fs'
import { basename, dirname } from 'node:path'

export type Check = { label: string; args: string[] }

const timer = 'tests/token-overview/refresh.mts'
const smoke = ['exec', 'node', 'tests/support/run-electron.mjs', 'smoke']
const sessions = 'tests/sessions/smoke.mts'
const overview = 'tests/token-overview/smoke.mts'
const desktop = ['tests/smoke.mjs', sessions, overview]

export function plan(
  files: string[],
  full = false,
  feature?: 'sessions' | 'token-overview' | 'aipro'
): Check[] {
  const checks: Check[] = []
  if (feature) files = []
  if (full || files.some((file) => file.endsWith('.md')))
    checks.push({ label: 'docs', args: ['docs:check'] })
  const code = files.filter((file) => !file.endsWith('.md'))
  const types = new Set<string>()
  const unit = new Set<string>()
  const windows = new Set<string>()

  const mcpOnly = [
    '.github/workflows/mcp.yml',
    '.codex/config.toml',
    'tests/support/dev-fixture.mts',
    'tests/support/devtools.mts',
    'tests/support/mcp-smoke.mts'
  ]
  const mcpFiles = [
    ...mcpOnly,
    'electron.vite.config.ts',
    'package.json',
    'pnpm-lock.yaml',
    'tests/support/electron.mts',
    'tests/support/fixtures.mts',
    'tests/support/run-electron.mjs'
  ]
  const mcp: Check[] =
    full || code.some((file) => mcpFiles.includes(file))
      ? [{ label: 'mcp', args: ['test:mcp'] }]
      : []
  if (full)
    return [
      ...checks,
      { label: 'full', args: ['check'] },
      { label: 'timer', args: [...smoke, timer] },
      ...mcp
    ]
  if (!code.length && !feature) return checks
  let lint = ['lint']
  if (feature) {
    const source = feature === 'aipro' ? 'src/providers/aipro' : 'src/features/' + feature
    const target = feature === 'aipro' ? 'tests/providers/aipro' : 'tests/' + feature
    lint = ['exec', 'eslint', '--cache', source, target]
    types.add('node')
    types.add('tests')
    unit.add(target)
    if (feature !== 'aipro') {
      types.add('web')
      windows.add(target + '/smoke.mts')
    }
  }
  for (const file of code) {
    const area = /^src\/features\/(sessions|token-overview)\/(renderer|shared|main)\//.exec(file)
    if (desktop.includes(file) || file === timer) {
      types.add('tests')
      windows.add(file)
    } else if (mcpOnly.includes(file)) {
      types.add('tests')
      unit.add('tests/devtools.test.ts')
    } else if (area) {
      const [, name, layer] = area
      if (layer !== 'renderer') {
        types.add('node')
        unit.add('tests/' + name)
        if (name === 'token-overview') unit.add('tests/sessions/report.test.ts')
      }
      if (layer !== 'main') {
        types.add('web')
        windows.add('tests/' + name + '/smoke.mts')
      }
    } else if (/^tests\/.*\.test\.tsx?$/.test(file)) {
      types.add('tests')
      if (existsSync(file)) unit.add(file)
    } else if (
      file.startsWith('src/providers/aipro/') ||
      file === 'src/features/usage/main/scope.ts'
    ) {
      types.add('node')
      unit.add('tests/providers/aipro')
      unit.add('tests/sessions')
      if (file !== 'src/providers/aipro/history.ts') unit.add('tests/token-overview')
    } else if (file.startsWith('src/features/usage/')) {
      if (!file.includes('/renderer/')) types.add('node')
      if (!file.includes('/main/')) types.add('web')
      if (file.includes('/shared/')) unit.add('tests/sessions')
      if (!file.includes('/main/')) unit.add('tests/token-overview')
      windows.add(sessions)
      windows.add(overview)
      if (file.endsWith('/use-usage.ts')) windows.add(timer)
    } else if (file.startsWith('src/main/') || file.startsWith('src/preload/')) {
      types.add('node')
      for (const entry of desktop) windows.add(entry)
    } else if (file.startsWith('src/renderer/')) {
      types.add('web')
      if (
        /\/(code-block|diff-viewer|message|trace|sheet|highlighter|use-highlighted-code)\.tsx?$/.test(
          file
        )
      )
        windows.add(sessions)
      else if (/\/(chart|progress)\.tsx$/.test(file)) windows.add(overview)
      else for (const entry of desktop) windows.add(entry)
    } else if (file.startsWith('tests/support/')) {
      types.add('tests')
      if (file.includes('/verify')) unit.add('tests/verify.test.ts')
      else if (file.includes('/release')) unit.add('tests/release.test.ts')
      else if (file.endsWith('/audit-history.mts')) unit.add('tests/sessions/history-audit.test.ts')
      else if (file.endsWith('/fixtures.mts')) unit.add('tests/sessions/report.test.ts')
      else for (const entry of desktop) windows.add(entry)
    } else if (file.startsWith('.github/workflows/')) unit.add('tests/workflows.test.ts')
    else if (file === 'eslint.config.mjs') {
      unit.add('tests/import-boundaries.test.ts')
      unit.add('tests/no-comment.test.ts')
    } else {
      types.add('node')
      types.add('web')
      types.add('tests')
    }
  }
  if (unit.size) {
    const targets = [...unit].filter((file) => !unit.has(dirname(file))).sort()
    checks.push({ label: 'unit', args: ['exec', 'vitest', 'run', ...targets] })
  }
  const names = [...types].sort()
  if (names.length === 1)
    checks.push({ label: 'types/' + names[0], args: ['typecheck:' + names[0]] })
  else if (names.length)
    checks.push({
      label: 'types',
      args:
        names.length === 3
          ? ['typecheck']
          : ['run', '--parallel', '/^typecheck:(' + names.join('|') + ')$/']
    })
  checks.push({ label: 'lint', args: lint })
  if (windows.size) {
    checks.push({ label: 'build', args: ['exec', 'electron-vite', 'build'] })
    checks.push({ label: 'smoke', args: [...smoke, ...[...windows].sort()] })
  }
  return [...checks, ...mcp]
}

export function snapshotTargets(files: string[]): string[] {
  const selectors: Record<string, string | string[]> = {
    'detail-page.tsx': '[aria-label="会话详情"]',
    'conversation.tsx': ['[aria-label="主会话"]', '[aria-label="子任务对话"]'],
    'reply.tsx': '[aria-label="主会话"]',
    'find-bar.tsx': '[aria-label="查找当前对话"]',
    'steps.tsx': '[data-slot="trace"]',
    'session-skeleton.tsx': '[aria-label="正在读取会话"]',
    'session-summary.tsx': '[aria-label="会话摘要"]',
    'sessions-page.tsx': '[aria-label="会话翻页"]',
    'session-row.tsx': '[aria-label="会话列表"] li:first-child',
    'usage-summary.tsx': '[aria-label="用量摘要"]',
    'usage-ranking.tsx': '[aria-label="模型排名"]',
    'usage-trend.tsx': '[aria-label^="用量趋势"]',
    'navigation.ts': '[aria-label="主导航"]',
    'App.tsx': '[aria-label="主导航"]'
  }
  const targets = files
    .filter((file) => file.startsWith('src/') && file.includes('/renderer/'))
    .flatMap((file) => selectors[basename(file)] ?? 'main')
  return [...new Set(targets)]
}
