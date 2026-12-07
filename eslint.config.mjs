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
    plugins: { project: { rules: { 'no-comment': noComment } } },
    rules: { 'project/no-comment': 'error' }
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
