import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// No hard-coded colours in feature code (ATOL-012): hex and rgb()/hsl() literals are only allowed in
// src/theme/** (the single tokens file). Everything else imports tokens or uses theme.useToken().
const COLOUR = String.raw`^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$|(?:rgb|rgba|hsl|hsla)\(`;
const noHardCodedColours = {
  'no-restricted-syntax': [
    'error',
    {
      selector: `Literal[value=/${COLOUR}/]`,
      message: 'Hard-coded colour. Import it from src/theme (tokens.ts) instead.',
    },
    {
      selector: `TemplateElement[value.raw=/#[0-9a-fA-F]{6}\\b|(?:rgb|rgba|hsl|hsla)\\(/]`,
      message: 'Hard-coded colour in template. Use theme tokens.',
    },
  ],
};

export default tseslint.config(
  {
    ignores: [
      'dist',
      'node_modules',
      'coverage',
      'e2e/.results',
      'e2e/.report',
      'src/theme/statusMap.generated.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    rules: {
      // Plugin v7's recommended set adds React Compiler rules; this app does not use the compiler (D-105).
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      ...jsxA11y.flatConfigs.recommended.rules,
      ...noHardCodedColours,
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
    },
  },
  // The tokens file and tests may contain colour literals.
  {
    files: ['src/theme/**', '**/*.test.{ts,tsx}', 'src/test/**'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    files: ['scripts/**/*.mjs', 'e2e/**/*.mjs', '*.config.{js,ts}'],
    languageOptions: { globals: { ...globals.node } },
  },
);
