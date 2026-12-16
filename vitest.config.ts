import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // .tsx 先留口子：目前没有组件测试，将来加 jsdom 环境时不必再改这里
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx']
  }
});
