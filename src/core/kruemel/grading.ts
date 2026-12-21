// Wertung in Lernkrümel (KRUEMEL.md): höchstens 2 Versuche, bester zählt, anteilig;
// Umfrage und Infofolie werden nicht gewertet. Gleiche Regeln wie in der Datenbank
// (kruemel_record_attempt, private.kruemel_refresh_progress).

export const MAX_ATTEMPTS = 2

export type Attempt = {
  questionIndex: number
  attempt: number // 1 oder 2
  correctness: number | null // null bei Umfrage
  closed: boolean
  createdAt: string // ISO
}

export type AssignmentStatus = 'missing' | 'started' | 'done' | 'late' | 'incomplete'

const UNGRADED = new Set(['poll', 'slide'])

/** Zählt die Frage für das Ergebnis? */
export function isGraded(type: string): boolean {
  return !UNGRADED.has(type)
}

/** Muss die Frage beantwortet werden, damit die Hausaufgabe erledigt ist? */
export function needsAnswer(type: string): boolean {
  return type !== 'slide'
}

/** Ist die Frage nach diesem Versuch abgeschlossen (Lösung wird gezeigt)? */
export function closesQuestion(type: string, attempt: number, correctness: number | null): boolean {
  return type === 'poll' || attempt >= MAX_ATTEMPTS || (correctness ?? 0) >= 1
}

/** Bester Versuch je Frage (Index → correctness). */
export function bestByQuestion(attempts: Attempt[]): Map<number, number> {
  const best = new Map<number, number>()
  for (const a of attempts) {
    if (a.correctness == null) continue
    best.set(a.questionIndex, Math.max(best.get(a.questionIndex) ?? 0, a.correctness))
  }
  return best
}

/** Ergebnis 0..1: Durchschnitt der besten Versuche über gewertete Fragen; fehlende zählen 0. */
export function assignmentScore(types: string[], attempts: Attempt[]): number {
  const best = bestByQuestion(attempts)
  let graded = 0
  let sum = 0
  types.forEach((type, i) => {
    if (!isGraded(type)) return
    graded++
    sum += best.get(i) ?? 0
  })
  return graded === 0 ? 1 : Math.min(1, sum / graded)
}

/** Ergebnis in ganzen Prozent. */
export function scorePercent(score: number): number {
  return Math.round(score * 100)
}

/** Zeitpunkt, zu dem alle nötigen Fragen abgeschlossen waren, sonst null. */
export function finishedAt(types: string[], attempts: Attempt[]): string | null {
  const closedAt = new Map<number, string>()
  for (const a of attempts) {
    if (a.closed) closedAt.set(a.questionIndex, a.createdAt)
  }
  let last: string | null = null
  for (let i = 0; i < types.length; i++) {
    if (!needsAnswer(types[i])) continue
    const at = closedAt.get(i)
    if (!at) return null
    if (!last || at > last) last = at
  }
  return last ?? (attempts.length > 0 ? attempts[0].createdAt : null)
}

/**
 * Status eines Kindes. `now` entscheidet, ob „angefangen“ nach der Frist als
 * „unvollständig“ gilt (nur in der Lehrkraft-Übersicht).
 */
export function assignmentStatus(
  types: string[],
  attempts: Attempt[],
  dueAt: string,
  now: Date = new Date(),
): AssignmentStatus {
  if (attempts.length === 0) return 'missing'
  const done = finishedAt(types, attempts)
  if (done) return new Date(done) > new Date(dueAt) ? 'late' : 'done'
  return now > new Date(dueAt) ? 'incomplete' : 'started'
}

export const STATUS_LABEL: Record<AssignmentStatus, { symbol: string; text: string }> = {
  missing: { symbol: '–', text: 'fehlt' },
  started: { symbol: '…', text: 'angefangen' },
  done: { symbol: '✓', text: 'erledigt' },
  late: { symbol: '⏰', text: 'verspätet' },
  incomplete: { symbol: '…', text: 'unvollständig' },
}
