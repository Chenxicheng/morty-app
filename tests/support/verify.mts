import { spawnSync } from 'node:child_process'
import { closeSync, openSync, readFileSync, unlinkSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { stripVTControlCharacters, parseArgs } from 'node:util'

import { plan, snapshotTargets, type Check } from './verify-plan.mts'

const { values } = parseArgs({
  options: {
    help: { type: 'boolean', short: 'h' },
    plan: { type: 'boolean' },
    full: { type: 'boolean' },
    feature: { type: 'string' },
    base: { type: 'string' }
  }
})

if (values.help) {
  console.log(
    'pnpm verify [--plan] [--base <commit> | --feature <name> | --full]\n  --feature  Verify sessions, token-overview or aipro independently\n  --plan  Show commands without running them\n  --base  Include changes between this commit and HEAD\n  --full  Run documentation, full code and MCP checks'
  )
  process.exit(0)
}

function gitPaths(...args: string[]): string[] {
  const result = spawnSync('git', args, { encoding: 'utf8' })
  if (result.status !== 0) {
    const reason = result.error?.message ?? result.stderr.trim()
    console.error('FAIL  git  ' + reason.slice(0, 400))
    process.exit(result.status ?? 1)
  }
  return result.stdout.split('\0').filter(Boolean)
}

function changedFiles(base?: string): string[] {
  const files = gitPaths(
    '--no-optional-locks',
    'status',
    '--porcelain=v1',
    '--no-renames',
    '--untracked-files=all',
    '-z'
  ).map((line) => line.slice(3))
  if (base) {
    const diff = gitPaths(
      'diff',
      '--name-only',
      '--no-renames',
      '-z',
      '--end-of-options',
      base,
      'HEAD',
      '--'
    )
    return [...new Set([...files, ...diff])]
  }
  return files
}

function run(check: Check): number {
  const start = performance.now()
  const log = join(tmpdir(), 'morty-verify-' + randomUUID() + '.log')
  const fd = openSync(log, 'wx', 0o600)
  const pnpm = process.env['npm_execpath'] || 'pnpm'
  const command = /\.[cm]?js$/.test(pnpm) ? [process.execPath, pnpm] : [pnpm]
  const result = spawnSync(command[0], [...command.slice(1), ...check.args], {
    stdio: ['ignore', fd, fd]
  })
  closeSync(fd)
  const elapsed = ((performance.now() - start) / 1000).toFixed(2) + 's'
  const output = stripVTControlCharacters(readFileSync(log, 'utf8'))
  const lines = output.split(/\r?\n/)
  if (result.status !== 0) {
    const at = lines.findIndex((line) =>
      /\bFAIL\b|error TS\d+|AssertionError|^Error:|^\[error\]|\s+error\s+/.test(line)
    )
    const context = at < 0 ? lines.slice(-14) : lines.slice(Math.max(0, at - 1), at + 13)
    const failedCommand = lines.findLast((line) => line.startsWith('$ '))?.slice(2)
    console.error(
      'FAIL  ' +
        check.label +
        '  ' +
        elapsed +
        '  ' +
        (failedCommand ?? 'pnpm ' + check.args.join(' ')).slice(0, 180)
    )
    console.error(result.error?.message ?? context.join('\n').trim().slice(0, 1600))
    console.error('LOG   ' + log)
    return result.status ?? 1
  }
  unlinkSync(log)
  const passed = output.match(/^\s*Tests\s+(\d+) passed/m)?.[1]
  const smoke = lines.filter((line) => /^Electron .*passed/.test(line)).length
  const summary = [passed && passed + ' tests', smoke && smoke + ' smoke', elapsed].filter(Boolean)
  console.log('PASS  ' + check.label + '  ' + summary.join('  '))
  const warnings = lines.filter((line) =>
    /^\(!\)|^\[warn\]|^WARN\b|\d+ warnings?\b/i.test(line.trim())
  )
  for (const line of warnings.slice(0, 3))
    console.log(
      'WARN  ' +
        line
          .trim()
          .replace(/^\(!\) | Consider:$/g, '')
          .slice(0, 180)
    )
  return 0
}

const feature = values.feature
if (
  feature !== undefined &&
  (values.full ||
    values.base !== undefined ||
    (feature !== 'sessions' && feature !== 'token-overview' && feature !== 'aipro'))
) {
  console.error('Use --feature sessions, token-overview or aipro without --base or --full')
  process.exit(1)
}
const files = values.full || feature ? [] : changedFiles(values.base)
const checks = plan(files, values.full, feature)
if (!checks.length) console.log('SKIP  No changes. Use --full for complete verification.')
for (const check of checks) {
  if (values.plan) {
    console.log('PLAN  pnpm ' + check.args.join(' '))
    continue
  }
  const code = run(check)
  if (code !== 0) {
    process.exitCode = code
    break
  }
}

if (!process.exitCode) {
  const targets = snapshotTargets(files)
  if (targets.length) console.log('UI    pnpm dev:fixture · MCP selector: ' + targets.join(' | '))
}
