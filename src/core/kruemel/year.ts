// Jahresübersicht eines Kurses (KRUEMEL.md 8): Kinder × freigegebene Hausaufgaben.
// Grundlage ist der Fortschritt je Kind (assignment_progress), den die Datenbank nach denselben
// Regeln führt wie die Einzelübersicht (bester Versuch, Abschluss, verspätet).
import type { StudentRef } from './assignment'
import type { AssignmentStatus } from './grading'

export type YearAssignment = { id: string; title: string; releaseAt: string; dueAt: string }

export type YearProgress = {
  assignmentId: string
  studentId: string
  finishedAt: string | null
  late: boolean
  /** 0..1 */
  score: number
}

export type YearCell = {
  status: AssignmentStatus
  /** 0..1, null wenn nichts bearbeitet */
  score: number | null
  /** zählt für den Durchschnitt: Frist vorbei oder erledigt */
  counts: boolean
}

export type YearRow = {
  student: StudentRef
  /** je Hausaufgabe (Reihenfolge wie assignments) */
  cells: YearCell[]
  done: number
  late: number
  /** Frist vorbei, nicht (vollständig) bearbeitet */
  missing: number
  /** Frist läuft noch, nicht fertig */
  open: number
  /** ⌀ über Hausaufgaben mit abgelaufener Frist oder erledigt; fehlende zählen 0 */
  average: number | null
}

/** Status aus dem Fortschritt (wie assignmentStatus aus den Versuchen) */
export function progressStatus(
  p: YearProgress | undefined,
  dueAt: string,
  now: Date,
): AssignmentStatus {
  if (!p) return 'missing'
  if (p.finishedAt) return p.late ? 'late' : 'done'
  return now > new Date(dueAt) ? 'incomplete' : 'started'
}

export function yearOverview(
  assignments: readonly YearAssignment[],
  students: readonly StudentRef[],
  progress: readonly YearProgress[],
  now: Date,
): YearRow[] {
  const byKey = new Map(progress.map((p) => [`${p.assignmentId}:${p.studentId}`, p]))
  const withProgress = new Set(progress.map((p) => p.studentId))
  return students
    .filter((s) => s.active || withProgress.has(s.id))
    .map((student) => {
      let done = 0
      let late = 0
      let missing = 0
      let open = 0
      let sum = 0
      let counted = 0
      const cells = assignments.map((a): YearCell => {
        const p = byKey.get(`${a.id}:${student.id}`)
        const status = progressStatus(p, a.dueAt, now)
        const over = now > new Date(a.dueAt)
        const finished = status === 'done' || status === 'late'
        if (status === 'done') done++
        else if (status === 'late') late++
        else if (over) missing++
        else open++
        const counts = over || finished
        if (counts) {
          counted++
          sum += p?.score ?? 0
        }
        return { status, score: p ? p.score : null, counts }
      })
      return {
        student,
        cells,
        done,
        late,
        missing,
        open,
        average: counted ? sum / counted : null,
      }
    })
    .sort((a, b) => a.student.name.localeCompare(b.student.name, 'de'))
}
