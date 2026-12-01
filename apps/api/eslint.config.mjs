import tseslint from 'typescript-eslint';
import apiStyle from '../../scripts/eslint-api-style.mjs';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/.next/**', 'apps/*-backup/**'] },
  { files: ['src/**/*.ts', 'test/**/*.ts'], languageOptions: { parser: tseslint.parser },
    plugins: { 'api-style': apiStyle }, rules: {
      'api-style/multiline-empty-block': 'error',
      'no-trailing-spaces': 'error',
      'lines-between-class-members': ['error', 'always'],
      'brace-style': ['error', 'allman', { allowSingleLine: false }],
      'curly': ['error', 'all'],
      'max-statements-per-line': ['error', { max: 1 }],
      'indent': ['error', 2, { SwitchCase: 1 }],
    } },
);
