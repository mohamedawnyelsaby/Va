import { defineConfig } from 'vitest/config';
import path from 'path';

// The database suite: separate from the unit suite on purpose, so `npm test`
// stays database-free and this one only ever runs against a throwaway Postgres.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/db/**/*.test.ts'],
    globals: true,
    fileParallelism: false,
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
