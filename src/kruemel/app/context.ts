import { createContext, useContext } from 'react'
import type { KruemelBackend, KruemelMe } from '../backend'

export type KruemelContextValue = {
  backend: KruemelBackend
  /** undefined = wird geladen, null = nicht angemeldet */
  me: KruemelMe | null | undefined
  setMe(me: KruemelMe | null): void
  /** Ladefehler beim Start */
  error: string | null
}

export const KruemelContext = createContext<KruemelContextValue | null>(null)

export function useKruemel(): KruemelContextValue {
  const value = useContext(KruemelContext)
  if (!value) throw new Error('KruemelContext fehlt')
  return value
}
