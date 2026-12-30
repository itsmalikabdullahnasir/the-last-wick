import next from 'eslint-config-next/core-web-vitals';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['**/node_modules', '**/.next', '**/dist', '**/.wrangler', '**/drizzle', '**/next-env.d.ts', 'playwright-report', 'test-results'] },
  ...ts.configs.recommended,
  ...next.map((c) => ({ ...c, files: c.files ?? ['apps/web/**/*.{ts,tsx}'] })),
  {
    settings: { next: { rootDir: 'apps/web' }, react: { version: '19' } },
    rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', ignoreRestSiblings: true }], 'no-console': ['error', { allow: ['error', 'warn'] }], eqeqeq: ['error', 'smart'] },
  },
  { files: ['scripts/**', '**/scripts/**', 'e2e/**'], rules: { 'no-console': 'off' } },
);
