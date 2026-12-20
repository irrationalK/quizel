// Edge Function kruemel-check (KRUEMEL.md 7). Die Logik steht in src/kruemel/check/ und wird
// vor dem Deploy mit `npm run build:edge` nach ./bundle/server.js gebündelt.
// Die Schlüssel setzt Supabase selbst als Umgebungsvariablen der Funktion.
import { createServer } from './bundle/server.js'

const env = (name: string): string => {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`${name} fehlt`)
  return value
}

Deno.serve(
  createServer({
    url: env('SUPABASE_URL'),
    anonKey: env('SUPABASE_ANON_KEY'),
    serviceKey: env('SUPABASE_SERVICE_ROLE_KEY'),
  }),
)
