import { useState } from 'react'
import { parseQuizJson, type QuizContent } from '../../core/quizSchema'

export type QuizImport = {
  busy: boolean
  errors: string[]
  /** prüft und speichert; gibt die neue Quiz-ID zurück oder null bei Fehlern */
  importText(json: string): Promise<string | null>
  reset(): void
}

/** Prüft eine Quizel-Datei und legt das Quiz an (für Dialog und Ablegen auf der Bibliothek). */
export function useQuizImport(
  create: (quiz: QuizContent) => Promise<string>,
  onImported: (id: string) => void,
): QuizImport {
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<string[]>([])

  async function importText(json: string) {
    setErrors([])
    const parsed = parseQuizJson(json)
    if (!parsed.ok) {
      setErrors(parsed.errors)
      return null
    }
    setBusy(true)
    try {
      const id = await create(parsed.value)
      onImported(id)
      return id
    } catch (e) {
      setErrors([e instanceof Error ? e.message : 'Das Quiz konnte nicht gespeichert werden.'])
      return null
    } finally {
      setBusy(false)
    }
  }

  return { busy, errors, importText, reset: () => setErrors([]) }
}
