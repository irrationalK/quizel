import { useState } from 'react'
import type { Question } from '../../core/quizSchema'
import { TextArea } from '../../ui'

/** Gemeinsame Felder – alles andere ist typspezifisch */
const BASE_KEYS = ['id', 'type', 'prompt', 'media', 'timeLimit', 'points', 'tags', 'explanation']

function specific(q: Question): Record<string, unknown> {
  return Object.fromEntries(Object.entries(q).filter(([k]) => !BASE_KEYS.includes(k)))
}

/**
 * Rückfall für Aufgabentypen ohne eigenes Formular: typspezifische Felder als JSON
 * (Format wie in CLAUDE.md 7.3).
 */
export function JsonFields({
  question,
  onChange,
}: {
  question: Question
  onChange(next: Question): void
}) {
  const json = JSON.stringify(specific(question), null, 2)
  const [state, setState] = useState({ text: json, json })
  let text = state.text
  // andere Frage ausgewählt bzw. von außen geändert: Text neu setzen
  if (state.json !== json) {
    text = sameJson(state.text, json) ? state.text : json
    setState({ text, json })
  }
  const [error, setError] = useState<string | null>(null)

  return (
    <TextArea
      label="Felder dieses Aufgabentyps (JSON)"
      hint="Für diesen Typ gibt es noch kein Formular. Format wie beim JSON-Import."
      rows={Math.min(24, Math.max(6, text.split('\n').length + 1))}
      spellCheck={false}
      style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-sm)' }}
      value={text}
      error={error ?? undefined}
      onChange={(e) => {
        setState({ text: e.target.value, json })
        try {
          const parsed: unknown = JSON.parse(e.target.value)
          if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
            setError('Erwartet wird ein JSON-Objekt { … }.')
            return
          }
          setError(null)
          const base = Object.fromEntries(
            Object.entries(question).filter(([k]) => BASE_KEYS.includes(k)),
          )
          onChange({ ...(parsed as object), ...base } as Question)
        } catch {
          setError('Kein gültiges JSON.')
        }
      }}
    />
  )
}

function sameJson(text: string, json: string): boolean {
  try {
    return JSON.stringify(JSON.parse(text), null, 2) === json
  } catch {
    return false
  }
}
