import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/*
 * Im Frontend NUR die öffentliche URL und der anon-/publishable-Schlüssel.
 * Der service_role-Schlüssel gehört nie ins Repository oder ins Frontend.
 */
// Leerzeichen/Zeilenumbrüche aus kopierten Werten entfernen – sonst scheitert z. B. Realtime
const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

export const isSupabaseConfigured = Boolean(url && anonKey)

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anonKey!, {
      auth: { persistSession: true, autoRefreshToken: true },
    })
  : null

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase ist nicht konfiguriert (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY fehlen).',
    )
  }
  return supabase
}
