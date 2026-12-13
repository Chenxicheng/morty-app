import { isBuiltin } from 'node:module'
import { dirname, relative, resolve, sep } from 'node:path'
import { defineConfig } from 'eslint/config'
import css from '@eslint/css'
import html from '@html-eslint/eslint-plugin'
import tseslint from '@electron-toolkit/eslint-config-ts'
import eslintConfigPrettier from '@electron-toolkit/eslint-config-prettier'
import eslintPluginReact from 'eslint-plugin-react'
import eslintPluginReactHooks from 'eslint-plugin-react-hooks'
import eslintPluginReactRefresh from 'eslint-plugin-react-refresh'
import ts from 'typescript'

const noComment = {
  meta: { type: 'suggestion', schema: [], messages: { ordinary: 'Remove this ordinary comment.' } },
  create(context) {
    const source = context.sourceCode
    const comments = source.comments ?? source.getAllComments()
    for (const comment of comments) {
      if (comment.type === 'Shebang') continue
      if (comment.type === 'Line' && comment.value.startsWith('/')) {
        const directive = ts.preProcessFile(source.getText(comment), false)
        if (
          directive.isLibFile ||
          directive.typeReferenceDirectives.length ||
          directive.libReferenceDirectives.length ||
          directive.referencedFiles.length
        ) continue
      }
      const isTypeScriptDirective =
        ['Line', 'Block'].includes(comment.type) &&
        /^\s*@ts-(check|nocheck|ignore|expect-error)\b/.test(comment.value)
      if (isTypeScriptDirective) continue
      context.report({ node: comment, messageId: 'ordinary' })
    }
    return {}
  }
}

const src = resolve(import.meta.dirname, 'src')

function layerOf(file) {
  const [root, , area] = relative(src, file).split(sep)
  if (root !== 'features') return root
  return ['main', 'preload', 'renderer', 'shared'].includes(area) ? area : 'features'
}

function dependencyOf(specifier, from) {
  const path = specifier.split(/[?#]/)[0]
  if (path.startsWith('@/')) return layerOf(resolve(src, 'renderer/src', path.slice(2)))
  if (path.startsWith('.') || path.startsWith('/')) return layerOf(resolve(dirname(from), path))
  if (path.startsWith('node:') || isBuiltin(path)) return 'node'
  if (/^react(-dom)?(\/|$)/.test(path)) return 'react'
  if (/^electron(\/|$)/.test(path)) return 'electron'
  return 'package'
}

const forbidden = {
  providers: ['electron', 'react', 'features', 'main', 'preload', 'renderer', 'shared'],
  shared: ['node', 'electron', 'main', 'preload', 'renderer', 'providers'],
  renderer: ['node', 'electron', 'main', 'preload', 'providers'],
  preload: ['main', 'renderer', 'providers']
}

const importBoundaries = {
  meta: {
    type: 'problem',
    schema: [],
    messages: { invalid: '{{layer}} cannot import {{name}}. See docs/rules/project-structure.md.' }
  },
  create(context) {
    const layer = layerOf(context.filename)
    const blocked = forbidden[layer]
    if (!blocked) return {}
    function check(node) {
      const name = node?.type === 'TemplateLiteral' && node.expressions.length === 0
        ? node.quasis[0].value.cooked
        : node?.value
      if (typeof name === 'string' && blocked.includes(dependencyOf(name, context.filename))) {
        context.report({ node, messageId: 'invalid', data: { layer, name } })
      }
    }
    return {
      'ImportDeclaration, ExportAllDeclaration, ExportNamedDeclaration, ImportExpression': (node) => check(node.source),
      'CallExpression[callee.name="require"]': (node) => check(node.arguments[0]),
      TSExternalModuleReference: (node) => check(node.expression),
      TSImportType: (node) => check(node.source ?? node.argument)
    }
  }
}

export default defineConfig(
  { ignores: ['**/node_modules', '**/dist', '**/out'] },
  {
    files: ['**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'],
    extends: [
      ...tseslint.configs.recommended,
      eslintPluginReact.configs.flat.recommended,
      eslintPluginReact.configs.flat['jsx-runtime'],
      eslintConfigPrettier
    ],
    settings: { react: { version: 'detect' } }
  },
  {
    files: ['**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': eslintPluginReactHooks,
      'react-refresh': eslintPluginReactRefresh
    },
    rules: {
      ...eslintPluginReactHooks.configs.recommended.rules,
      ...eslintPluginReactRefresh.configs.vite.rules
    }
  },
  {
    files: ['**/*.css'],
    plugins: { css },
    language: 'css/css',
    languageOptions: { tolerant: true }
  },
  { files: ['**/*.html'], plugins: { html }, language: 'html/html' },
  {
    files: ['{src,tests}/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts,css,html}'],
    plugins: { project: { rules: { 'no-comment': noComment, 'import-boundaries': importBoundaries } } },
    rules: { 'project/no-comment': 'error' }
  },
  {
    files: ['src/**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'],
    rules: { 'project/import-boundaries': 'error' }
  },
  {
    files: ['src/renderer/src/components/ui/reui/data-grid/*.tsx'],
    rules: {
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      'react/prop-types': 'off',
      'react-hooks/refs': 'off',
      'react-refresh/only-export-components': 'off'
    }
  }
)
