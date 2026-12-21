import react from '@vitejs/plugin-react'
import { renameSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

// Lernkrümel (Hausaufgaben, SuS-Seite) für https://lernkruemel.pausenbrot.net/ (KRUEMEL.md 2).
// Einstieg kruemel.html (im Entwicklungsserver unter …/kruemel.html), im Build als index.html.
const asIndex: Plugin = {
  name: 'kruemel-as-index',
  apply: 'build',
  writeBundle(options) {
    const dir = options.dir ?? 'dist-kruemel'
    renameSync(join(dir, 'kruemel.html'), join(dir, 'index.html'))
  },
}

export default defineConfig({
  base: '/',
  publicDir: 'public-kruemel',
  plugins: [react(), asIndex],
  build: {
    outDir: 'dist-kruemel',
    emptyOutDir: true,
    rollupOptions: {
      input: { kruemel: fileURLToPath(new URL('./kruemel.html', import.meta.url)) },
    },
  },
})
