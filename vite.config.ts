import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// GitHub Pages liefert die App unter /quizel/ aus.
export default defineConfig({
  base: '/quizel/',
  plugins: [react()],
  build: {
    rollupOptions: {
      // testmode.html: Beamer und Handy im Testmodus des Editors (als iframe)
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        testmode: fileURLToPath(new URL('./testmode.html', import.meta.url)),
      },
    },
  },
})
