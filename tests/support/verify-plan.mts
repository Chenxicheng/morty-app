import { existsSync } from 'node:fs'
import { basename, dirname } from 'node:path'

export type Check = { label: string; args: string[] }

export function plan(files: string[], full = false): Check[] {
  const checks: Check[] = []
  if (full || files.some((file) => file.endsWith('.md')))
    checks.push({ label: 'docs', args: ['docs:check'] })
  const code = files.filter((file) => !file.endsWith('.md'))
  const types = new Set<string>()
  const unit = new Set<string>()
  const windows = new Set<string>()
  let allSmoke = false
  let allUnit = false
  if (full) return [...checks, { label: 'full', args: ['check'] }]
  if (!code.length) return checks
  for (const file of code) {
    const view = /^src\/features\/(sessions|token-overview)\/renderer\//.exec(file)
    if (/^tests\/(?:sessions\/smoke\.mts|token-overview\/smoke\.mts|smoke\.mjs)$/.test(file)) {
      types.add('tests')
      windows.add(file)
    } else if (
      file.startsWith('src/main/') ||
      file.startsWith('src/preload/') ||
      file === 'src/features/usage/main/register-usage.ts'
    ) {
      types.add('node')
      allSmoke = true
    } else if (/^src\/features\/[^/]+\/shared\//.test(file)) {
      types.add('node')
      types.add('web')
      allUnit = true
      allSmoke = true
    } else if (
      file.startsWith('src/renderer/') ||
      file.startsWith('src/features/usage/renderer/')
    ) {
      types.add('web')
      if (file.startsWith('src/features/usage/renderer/')) unit.add('tests/token-overview')
      allSmoke = true
    } else if (view) {
      types.add('web')
      windows.add('tests/' + view[1] + '/smoke.mts')
    } else if (/^tests\/.*\.test\.tsx?$/.test(file)) {
      types.add('tests')
      if (existsSync(file)) unit.add(file)
      else allUnit = true
    } else if (/^src\/features\/sessions\/main\/(report|detail|display)\.ts$/.test(file)) {
      types.add('node')
      unit.add('tests/sessions')
    } else if (file === 'src/features/token-overview/main/report.ts') {
      types.add('node')
      unit.add('tests/sessions')
      unit.add('tests/token-overview')
    } else if (file.startsWith('src/providers/aipro/')) {
      types.add('node')
      unit.add('tests/providers/aipro')
      unit.add('tests/sessions')
      unit.add('tests/token-overview')
    } else if (file === 'src/features/usage/main/scope.ts') {
      types.add('node')
      allUnit = true
    } else return [...checks, { label: 'full', args: ['check'] }]
  }
  if (allUnit) checks.push({ label: 'unit', args: ['test:unit'] })
  else if (unit.size) {
    const targets = [...unit].filter((file) => !unit.has(dirname(file))).sort()
    checks.push({ label: 'unit', args: ['exec', 'vitest', 'run', ...targets] })
  }
  for (const name of types) checks.push({ label: 'types/' + name, args: ['typecheck:' + name] })
  checks.push({ label: 'lint', args: ['lint'] })
  if (allSmoke || windows.size) {
    checks.push({ label: 'build', args: ['exec', 'electron-vite', 'build'] })
    checks.push({
      label: 'smoke',
      args: allSmoke
        ? ['test:smoke']
        : ['exec', 'node', 'tests/support/run-electron.mjs', 'smoke', ...[...windows].sort()]
    })
  }
  return checks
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
