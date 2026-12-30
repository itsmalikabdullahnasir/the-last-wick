import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [cloudflareTest({ wrangler: { configPath: './wrangler.jsonc' }, miniflare: { bindings: { SHARED_SECRET: 'test-secret', WEB_URL: 'http://web.invalid', ALLOWED_ORIGINS: 'http://game.test' } } })],
  test: { testTimeout: 30_000 },
});
