import { defineConfig } from 'vite';
import path from 'node:path';

export default defineConfig({
  base: './',
  root: '.',
  publicDir: 'public',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@dsp': path.resolve(__dirname, 'src/dsp'),
      '@engine': path.resolve(__dirname, 'src/engine'),
      '@ui': path.resolve(__dirname, 'src/ui'),
      '@art': path.resolve(__dirname, 'art'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5312,
    strictPort: true,
    fs: {
      allow: [path.resolve(__dirname)],
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 5312,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: true,
  },
});
