import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { parse } from 'yaml'
import { plan } from './support/verify-plan.mts'

function workflow(name: string): ReturnType<typeof parse> {
  return parse(readFileSync('.github/workflows/' + name + '.yml', 'utf8'))
}

it.each(['code', 'docs'])('keeps %s checks on branches and non-version tags', (name) => {
  expect(workflow(name)).toMatchObject({
    on: {
      push: { branches: ['**'], 'tags-ignore': ['v*'] },
      workflow_call: name === 'code' ? expect.any(Object) : null
    }
  })
})

it('packs the checked renderer on the same Mac and limits candidates to release pushes', () => {
  const { jobs } = workflow('code')
  const { steps, env } = jobs.check
  expect(jobs.check['runs-on']).toBe('macos-latest')
  expect(env.PACKAGE_MAC).toContain("github.ref_type == 'branch'")
  expect(env.PACKAGE_MAC).toContain("github.event_name == 'push'")
  expect(env.PACKAGE_MAC).toContain(
    "startsWith(github.event.head_commit.message, 'chore(release):')"
  )
  const commands = steps.map((step: { run?: string; uses?: string }) => step.run ?? step.uses)
  const start = commands.indexOf('pnpm check')
  expect(start).toBeGreaterThan(-1)
  expect(commands.slice(start)).toEqual([
    'pnpm check',
    'node tests/support/run-electron.mjs smoke tests/token-overview/refresh.mts',
    'pnpm exec electron-builder --mac --arm64 --publish never',
    'node tests/support/release-cli.mts manifest mac',
    'pnpm test:mcp',
    'actions/upload-artifact@v7'
  ])
  for (const step of steps.slice(start + 2)) expect(step.if).toContain('env.PACKAGE_MAC')
  expect(steps.at(-1).with.name).toContain('morty-mac-candidate')
  expect(workflow('mcp')).toMatchObject({
    jobs: {
      navigation: {
        if: expect.stringContaining(
          "!startsWith(github.event.head_commit.message, 'chore(release):')"
        )
      }
    }
  })
})

it('promotes a verified candidate in the tag run or builds it through code checks', () => {
  const release = workflow('release-build')
  expect(release.jobs.checks.steps.slice(-3)).toMatchObject([
    {
      if: 'steps.plan.outputs.mac_run',
      uses: 'actions/download-artifact@v8',
      with: {
        name: 'morty-mac-candidate',
        'run-id': '${{ steps.plan.outputs.mac_run }}',
        'digest-mismatch': 'error'
      }
    },
    { if: 'steps.plan.outputs.mac_run', run: 'node tests/support/release-cli.mts verify-mac' },
    {
      if: 'steps.plan.outputs.mac_run',
      uses: 'actions/upload-artifact@v7',
      with: { name: 'morty-mac' }
    }
  ])
  expect(release).toMatchObject({
    on: { push: { tags: ['v*'] } },
    permissions: { contents: 'read' },
    jobs: {
      checks: {
        'runs-on': 'ubuntu-latest'
      },
      code: {
        if: "needs.checks.outputs.mac_run == ''",
        uses: './.github/workflows/code.yml',
        with: { package_mac: true, reuse_checks: "${{ needs.checks.outputs.code == 'reuse' }}" }
      },
      docs: { if: "needs.checks.outputs.docs != 'reuse'", uses: './.github/workflows/docs.yml' },
      build: { 'runs-on': 'windows-latest' }
    }
  })
})

it('restricts draft transfer to explicit deployment requests on the release branch', () => {
  const { on, jobs } = workflow('release-transfer')
  expect(Object.keys(on)).toEqual(['deployment'])
  const { transfer } = jobs
  expect(transfer.if.trim()).toBe(
    "github.event.deployment.ref == 'jingdi/aipro-token' && " +
      "github.event.deployment.task == 'transfer-installers' && " +
      "github.event.deployment.environment == 'morty-release-draft' && " +
      'github.event.deployment.production_environment == false'
  )
  expect(transfer.env).toMatchObject({
    BUILD_RUN_ID: '${{ github.event.deployment.payload.build_run_id }}',
    DRAFT_ID: '${{ github.event.deployment.payload.draft_id }}'
  })
  expect(transfer.steps[0].run).toContain('[[ "$BUILD_RUN_ID"')
  expect(transfer.steps[0].run).toContain('"$DRAFT_ID"')
  expect(transfer.permissions).toEqual({ actions: 'read', contents: 'write', deployments: 'write' })
  expect(transfer.steps.slice(-3)).toMatchObject([
    {
      uses: 'actions/download-artifact@v8',
      with: { 'run-id': '${{ env.BUILD_RUN_ID }}', 'digest-mismatch': 'error' }
    },
    { run: 'node tests/support/release-cli.mts transfer' },
    { if: 'always()', run: expect.stringContaining('/statuses') }
  ])
  expect(readFileSync('.github/workflows/release-build.yml', 'utf8')).not.toContain(
    'contents: write'
  )
})

it('includes the MCP integration check locally for each CI trigger, even with mixed changes', () => {
  const { on } = workflow('mcp')
  for (const file of on.push.paths) {
    const steps = plan(['src/features/sessions/main/report.ts', file])
    expect(
      steps.filter((step) => step.args.includes('test:mcp')),
      file
    ).toHaveLength(1)
  }
  expect(
    plan(['src/features/sessions/main/report.ts']).some((step) => step.args.includes('test:mcp'))
  ).toBe(false)
})
