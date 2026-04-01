import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import webExtension from 'vite-plugin-web-extension';
import { resolve } from 'path';

export default defineConfig({
  plugins: [
    svelte(),
    webExtension({
      manifest: 'public/manifest.json',
      watchFilePaths: ['public/manifest.json'],
      additionalInputs: [
        'src/overlay/index.html',
        'src/dashboard/index.html',
      ],
    }),
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  base: '',
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
});
