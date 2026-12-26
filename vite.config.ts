import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import photosPlugin from './vite-plugin-photos.ts';

export default defineConfig({
  // 飞牛网关子路径部署时可用 VITE_BASE_PATH=/app/four-seasons-card/ 覆盖
  base: process.env.VITE_BASE_PATH ?? './',
  plugins: [react(), photosPlugin()],
  server: { port: 5173 },
  build: { outDir: 'dist/web', assetsInlineLimit: 4096 }
});
