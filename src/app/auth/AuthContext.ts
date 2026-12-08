import type { Session } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'

export type AuthState = {
  /** Supabase ist konfiguriert (URL und Schlüssel vorhanden) */
  configured: boolean
  /** Sitzung bzw. Freigabe wird noch geladen */
  loading: boolean
  session: Session | null
  /** Mit E-Mail-Konto angemeldet (nicht anonym) – unabhängig von der Freigabe */
  signedIn: boolean
  /** Freigeschaltete Lehrkraft (steht auf der Freigabeliste) */
  isTeacher: boolean
}

export const AuthContext = createContext<AuthState>({
  configured: false,
  loading: false,
  session: null,
  signedIn: false,
  isTeacher: false,
})

export function useAuth(): AuthState {
  return useContext(AuthContext)
}
