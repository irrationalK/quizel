/**
 * Kurslisten: Namen bzw. Kürzel eines Kurses für Einzel- und Teamspiele („Namen aus Kursliste“).
 * Empfehlung: Kürzel oder Vorname + Initiale statt vollständiger Namen (Datensparsamkeit).
 */
import { CODES_MAX, CODE_MAX, cleanText, validatePresetName } from './teams'

export type CourseList = {
  id: string
  name: string
  members: string[]
  updatedAt: string
}

/** Namen einer Liste: bereinigt, ohne Leere, alphabetisch und ohne Doppelte */
export function courseCodes(members: readonly string[]): string[] {
  return [...new Set(members.map(cleanText).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'de'),
  )
}

/** Namen aus Freitext: eine Zeile pro Person (auch „;“ trennt) */
export function parseMembers(text: string): string[] {
  return text
    .split(/[\n\r;]+/)
    .map(cleanText)
    .filter(Boolean)
}

/** Kursliste prüfen; gibt verständliche Fehler zurück (leer = in Ordnung) */
export function validateCourseList(name: string, members: readonly string[]): string[] {
  const errors: string[] = []
  const nameError = validatePresetName(name)
  if (nameError) errors.push(nameError)
  const seen = new Set<string>()
  const clean = members.map(cleanText).filter(Boolean)
  if (clean.length === 0) errors.push('Die Liste enthält noch keine Namen.')
  for (const m of clean) {
    if (m.length > CODE_MAX) {
      errors.push(`„${m}“ ist zu lang (höchstens ${CODE_MAX} Zeichen).`)
    } else if (seen.has(m.toLowerCase())) {
      errors.push(`„${m}“ steht doppelt in der Liste.`)
    }
    seen.add(m.toLowerCase())
  }
  if (clean.length > CODES_MAX) errors.push(`Höchstens ${CODES_MAX} Namen pro Liste.`)
  return errors
}
