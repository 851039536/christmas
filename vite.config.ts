import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import photosPlugin from './vite-plugin-photos.ts';

export default defineConfig({
  base: './',
  plugins: [react(), photosPlugin()],
  server: { port: 5173 },
  build: { outDir: 'dist', assetsInlineLimit: 4096 }
});
