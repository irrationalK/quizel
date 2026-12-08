import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages liefert die App unter /quizel/ aus.
export default defineConfig({
  base: '/quizel/',
  plugins: [react()],
})
