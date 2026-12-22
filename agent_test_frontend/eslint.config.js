import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      // react-markdown passa `node` nos componentes customizados; o
      // desestructuring `{ node, ...props }` é o padrão da doc — o `node`
      // é descartado de propósito para não ir ao DOM.
      "@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true }],
      // shadcn exporta o variant (cva) junto do componente no mesmo arquivo.
      "react-refresh/only-export-components": [
        "error",
        { allowExportNames: ["buttonVariants"] },
      ],
    },
  },
])
