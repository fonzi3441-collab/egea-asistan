// Firestore kuralları ve Firebase deposu testleri: emülatör gerektirir (npm run test:kurallar).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test-kurallar/**/*.test.js'],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
  },
});
