import { defineConfig } from 'vite'

// Bündelt die Edge Function kruemel-check samt Prüf-Modulen der Aufgabentypen in eine Datei,
// die Deno ohne weitere Abhängigkeiten lädt: npm run build:edge
export default defineConfig({
  publicDir: false,
  build: {
    ssr: 'src/kruemel/check/server.ts',
    outDir: 'supabase/functions/kruemel-check/bundle',
    emptyOutDir: true,
    target: 'es2022',
    minify: false,
    rollupOptions: {
      output: { entryFileNames: 'server.js', format: 'es', inlineDynamicImports: true },
    },
  },
  ssr: { noExternal: true, target: 'webworker' },
})
