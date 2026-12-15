import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Served from https://<user>.github.io/jubilant-tribble/ on GitHub Pages.
export default defineConfig({
  base: process.env.GITHUB_PAGES ? '/jubilant-tribble/' : '/',
  plugins: [react()],
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
