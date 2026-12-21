import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// Startseite pausenbrot.net (reines HTML/CSS im Quizel-Design, ohne React)
const page = (name: string) => fileURLToPath(new URL(`./site/${name}.html`, import.meta.url))

export default defineConfig({
  root: 'site',
  base: '/',
  build: {
    outDir: '../dist-site',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: page('index'),
        impressum: page('impressum'),
        datenschutz: page('datenschutz'),
        anleitung: page('quizel-anleitung'),
        kruemelAnleitung: page('lernkruemel-anleitung'),
      },
    },
  },
})
