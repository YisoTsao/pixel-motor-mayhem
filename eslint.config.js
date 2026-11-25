import eslint from '@eslint/js'
import tseslint from 'typescript-eslint'
import globals from 'globals'
export default [
  { ignores: ['dist/**', 'dist-crazygames/**', 'node_modules/**', 'reports/**', 'public/**'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs,ts}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
]
