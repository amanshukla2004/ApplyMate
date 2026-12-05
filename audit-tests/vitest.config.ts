import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    dedupe: ['react', 'react-dom', 'lucide-react'],
    alias: {
      '@ext': path.resolve(__dirname, '../extension/src'),
      react: path.resolve(__dirname, 'node_modules/react'),
      'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
      'lucide-react': path.resolve(__dirname, 'node_modules/lucide-react'),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./setup.ts'],
    globals: true,
    include: ['unit/**/*.test.ts', 'integration/**/*.test.ts', 'integration/**/*.test.tsx', 'storage/**/*.test.ts'],
  },
});
