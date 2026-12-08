import type { QuizSummary } from '../../lib/quizzes'

/** Suche in Titel, Beschreibung und Tags (Groß-/Kleinschreibung egal, alle Wörter müssen passen). */
export function filterQuizzes(quizzes: readonly QuizSummary[], query: string): QuizSummary[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return [...quizzes]
  return quizzes.filter((q) => {
    const haystack = [q.title, q.description ?? '', ...q.tags].join(' ').toLowerCase()
    return words.every((w) => haystack.includes(w))
  })
}
