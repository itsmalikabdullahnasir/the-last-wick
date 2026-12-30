import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { testTimeout: 90_000, maxWorkers: 6 } });
