import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { parse } from 'yaml'
import { plan } from './support/verify-plan.mts'

function workflow(name: string): unknown {
  return parse(readFileSync('.github/workflows/' + name + '.yml', 'utf8'))
}

it.each(['code', 'docs'])('keeps %s checks on branches and non-version tags', (name) => {
  expect(workflow(name)).toMatchObject({
    on: { push: { branches: ['**'], 'tags-ignore': ['v*'] }, workflow_call: null }
  })
})

it('routes version tags to the installer build and runs each check unless reused', () => {
  const release = workflow('release-build')
  expect(release).toMatchObject({ on: { push: { tags: ['v*'] } } })
  for (const check of ['code', 'docs']) {
    expect(release).toMatchObject({
      jobs: {
        [check]: {
          needs: 'checks',
          if: 'needs.checks.outputs.' + check + " != 'reuse'",
          uses: './.github/workflows/' + check + '.yml'
        }
      }
    })
  }
})

it('includes the MCP integration check locally for each CI trigger, even with mixed changes', () => {
  const { on } = parse(readFileSync('.github/workflows/mcp.yml', 'utf8'))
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
