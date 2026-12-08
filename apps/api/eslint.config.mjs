import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'eslint.config.mjs', 'jest.config.js'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.jest } },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-extraneous-class': 'off',
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[object.name='process'][property.name='env']",
          message:
            'Read configuration through ConfigService (src/config); no process.env outside config/.',
        },
      ],
    },
  },
  {
    files: [
      'src/config/**/*.ts',
      'src/**/*.spec.ts',
      'test/**/*.ts',
      'prisma/**/*.ts',
      'src/scripts/**/*.ts',
      'src/main.ts',
    ],
    rules: { 'no-restricted-syntax': 'off' },
  },
);
