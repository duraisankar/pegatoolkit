import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'
import { PAGES, pages } from './build/pages.ts'

export default defineConfig({
  plugins: [svelte(), tailwindcss(), pages()],
  appType: 'mpa',
  build: { target: 'es2023', modulePreload: { polyfill: false }, rolldownOptions: { input: PAGES.map((p) => p.file) } },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
})
