import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { parse } from 'yaml'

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

it('runs a versioned actionlint image in code CI', () => {
  expect(workflow('code')).toMatchObject({
    jobs: {
      workflows: {
        steps: expect.arrayContaining([
          expect.objectContaining({
            uses: expect.stringMatching(/^docker:\/\/rhysd\/actionlint:\d+\.\d+\.\d+$/)
          })
        ])
      }
    }
  })
})
