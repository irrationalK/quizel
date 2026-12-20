import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// Quizel läuft unter https://quizel.pausenbrot.net/ (Pfad /).
// Für die Übergangszeit auf GitHub Pages: QUIZEL_BASE=/quizel/ npm run build
export default defineConfig({
  base: process.env.QUIZEL_BASE || '/',
  plugins: [react()],
  build: {
    rollupOptions: {
      // testmode.html: Beamer und Handy im Testmodus des Editors (als iframe)
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        testmode: fileURLToPath(new URL('./testmode.html', import.meta.url)),
        // Krümel (Hausaufgaben) für SuS; bis zur eigenen Adresse unter …/kruemel.html
        kruemel: fileURLToPath(new URL('./kruemel.html', import.meta.url)),
      },
    },
  },
})
