import eslint from '@electron-toolkit/eslint-config'
import eslintConfigPrettier from '@electron-toolkit/eslint-config-prettier'
import eslintPluginReact from 'eslint-plugin-react'
import eslintPluginReactHooks from 'eslint-plugin-react-hooks'
import eslintPluginReactRefresh from 'eslint-plugin-react-refresh'

export default [
  {
    ignores: [
      '**/node_modules',
      '**/dist',
      '**/out',
      '**/.shots',
      '**/.claude',
      'src/renderer/src/reactbits',
      'src/renderer/src/boardui'
    ]
  },
  eslint,
  eslintPluginReact.configs.flat.recommended,
  eslintPluginReact.configs.flat['jsx-runtime'],
  {
    settings: {
      react: {
        version: 'detect'
      }
    }
  },
  {
    files: ['**/*.{js,jsx,mjs}'],
    plugins: {
      'react-hooks': eslintPluginReactHooks,
      'react-refresh': eslintPluginReactRefresh
    },
    rules: {
      ...eslintPluginReactHooks.configs.recommended.rules,
      ...eslintPluginReactRefresh.configs.vite.rules,
      // plain JavaScript project: components are documented by use, not PropTypes
      'react/prop-types': 'off',
      // resetting local state when a dialog opens or an id changes is deliberate here
      'react-hooks/set-state-in-effect': 'off'
    }
  },
  {
    // scripts and tests run in Node, not the browser
    files: ['scripts/**', 'tests/**', 'src/main/**', 'src/preload/**', 'electron.vite.config.mjs'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        AbortSignal: 'readonly',
        performance: 'readonly',
        Buffer: 'readonly',
        setImmediate: 'readonly',
        __dirname: 'readonly'
      }
    }
  },
  eslintConfigPrettier
]
