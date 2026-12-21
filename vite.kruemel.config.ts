import react from '@vitejs/plugin-react'
import { renameSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

// Krümel (Hausaufgaben, SuS-Seite) für https://kruemel.pausenbrot.net/ (KRUEMEL.md 2).
// Gleicher Einstieg wie …/kruemel.html in Quizel, hier aber als index.html.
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
