import { useEffect, useState } from 'react'

/** Kurze Erfolgsmeldung, die nach `ms` Millisekunden von selbst verschwindet. */
export function useNotice(ms = 5000) {
  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(null), ms)
    return () => clearTimeout(id)
  }, [notice, ms])
  return [notice, setNotice] as const
}
