import { ESLint } from 'eslint'
import { expect, it } from 'vitest'

const eslint = new ESLint()
it.each([
  ['src/providers/demo/files.ts', "import {feature} from '../../features/demo'"],
  ['src/features/demo/shared/api.ts', "type Response = import('node:fs').Stats"],
  ['src/renderer/src/App.tsx', "import main = require('../../main')"],
  ['src/features/demo/renderer/page.tsx', 'import(`node:fs`)'],
  ['src/providers/demo/files.ts', "import {app} from 'electron'"],
  ['src/providers/demo/files.ts', "import {jsx} from 'react/jsx-runtime'"],
  ['src/providers/demo/files.ts', "export * from '../../features/demo/shared/api'"],
  ['src/features/demo/shared/api.ts', "import {readFile} from 'fs/promises'"],
  ['src/features/demo/shared/api.ts', "import type {IpcMain} from 'electron/main'"],
  ['src/features/demo/shared/api.ts', "export type {Page} from '../renderer/page'"],
  ['src/features/demo/renderer/page.tsx', "import('node:fs')"],
  ['src/renderer/src/lib/app.ts', "import {reader} from '../../../providers/demo/files'"],
  ['src/renderer/src/App.tsx', "import {main} from '@/../../main/index'"],
  ['src/features/demo/renderer/page.tsx', "import {load} from '../main/query'"],
  ['src/preload/index.ts', "require('../renderer/src/lib/app')"],
  ['src/features/demo/preload/index.ts', "import {load} from '../main/query'"],
  ['src/preload/index.ts', "import {data} from '../providers/demo/files'"]
])('rejects %s importing through %s', async (filePath, code) => {
  const [result] = await eslint.lintText(code, { filePath })
  expect(result.fatalErrorCount).toBe(0)
  expect(result.messages.map((m) => m.ruleId)).toContain('project/import-boundaries')
})

it.each([
  ['src/providers/demo/files.ts', "import type {FileHandle} from 'node:fs/promises'"],
  ['src/providers/demo/files.ts', "import {z} from 'zod'"],
  ['src/features/demo/shared/api.ts', "import type {Filters} from '../../usage/shared/usage'"],
  ['src/renderer/src/App.tsx', "import {Button} from '@/components/ui/button'"],
  ['src/features/demo/renderer/page.tsx', "import {useState} from 'react'"],
  ['src/features/demo/renderer/page.tsx', "import {api} from '../shared/api'"],
  ['src/preload/index.ts', "import {contextBridge} from 'electron'"],
  ['src/preload/index.ts', "import type {UsageApi} from '../features/usage/shared/api'"],
  ['src/features/demo/main/query.ts', "import {load} from '../../../providers/demo/files'"]
])('allows %s importing through %s', async (filePath, code) => {
  const [result] = await eslint.lintText(code, { filePath })
  expect(result.fatalErrorCount).toBe(0)
  expect(result.messages.map((m) => m.ruleId)).not.toContain('project/import-boundaries')
})
