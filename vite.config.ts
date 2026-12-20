import { defineConfig } from 'vite';
import { labBaselinePlugin } from './scripts/labBaselinePlugin';

export default defineConfig({
  base: './',
  plugins: [labBaselinePlugin()],
  build: { chunkSizeWarningLimit: 2000 },
  test: { include: ['src/**/*.test.ts'], testTimeout: 120000 },
} as never);
