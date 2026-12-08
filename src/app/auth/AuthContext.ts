import type { Session } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'

export type AuthState = {
  /** Supabase ist konfiguriert (URL und Schlüssel vorhanden) */
  configured: boolean
  /** Sitzung wird noch geladen */
  loading: boolean
  session: Session | null
  isTeacher: boolean
}

export const AuthContext = createContext<AuthState>({
  configured: false,
  loading: false,
  session: null,
  isTeacher: false,
})

export function useAuth(): AuthState {
  return useContext(AuthContext)
}
