import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import next from 'eslint-config-next/core-web-vitals';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/.next/**', '**/.venv/**', '**/next-env.d.ts', '**/AGENTS.md', '**/CLAUDE.md'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...next,
  { rules: { '@next/next/no-img-element': 'off' }, settings: { next: { rootDir: 'apps/web' }, react: { version: '19.3' } } },
);
