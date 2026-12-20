// CSV einer Hausaufgabe (KRUEMEL.md 8): wie in Quizel „;“, UTF-8 mit BOM, Dezimalkomma.
import type { Cell } from '../csv'
import type { StudentRow } from './assignment'
import { isGraded, STATUS_LABEL } from './grading'
import type { KruemelStats } from './stats'
import type { YearAssignment, YearRow } from './year'

const LEVEL_TEXT = { good: 'sicher', medium: 'teilweise', low: 'Förderbedarf' } as const

const percent = (share: number | null | undefined) =>
  share == null ? null : Math.round(share * 100)

const dateTime = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' })

/** je Frage und je Thema */
export function assignmentSummaryRows(stats: KruemelStats): Cell[][] {
  const rows: Cell[][] = [
    [
      'Frage',
      'Typ',
      'Aufgabe',
      'Themen',
      'Bearbeitet',
      'Kinder',
      'Richtig 1. Versuch (%)',
      'Richtig gesamt (%)',
      '2. Versuche',
      'Im 2. Versuch richtig',
      'Häufigster Fehler',
      'Anzahl',
    ],
  ]
  for (const s of stats.questions) {
    rows.push([
      s.index + 1,
      s.typeLabel,
      s.question.prompt,
      (s.question.tags ?? []).join(', '),
      s.answered,
      s.participants,
      percent(s.firstShare),
      percent(s.bestShare),
      s.scored ? s.secondTries : null,
      s.scored ? s.improved : null,
      s.topMistake?.text ?? null,
      s.topMistake?.count ?? null,
    ])
  }
  rows.push([])
  rows.push(['Thema', 'Fragen', 'Richtig (%)', 'Einschätzung'])
  for (const t of stats.tags) rows.push([t.tag, t.questions, percent(t.share), LEVEL_TEXT[t.level]])
  return rows
}

/** je Kind: Status, Ergebnis, Abschluss, verspätet, je gewertete Frage bester Versuch und Versuche */
export function assignmentStudentRows(
  types: readonly string[],
  rows: readonly StudentRow[],
): Cell[][] {
  const graded = types.flatMap((t, i) => (isGraded(t) ? [i] : []))
  const header: Cell[] = [
    'Name',
    'Status',
    'Ergebnis (%)',
    'Abschluss',
    'Verspätet',
    'In Kursliste',
  ]
  for (const i of graded) header.push(`F${i + 1} richtig (%)`, `F${i + 1} Versuche`)
  const out: Cell[][] = [header]
  for (const r of rows) {
    const row: Cell[] = [
      r.student.name,
      STATUS_LABEL[r.status].text,
      percent(r.score),
      r.finishedAt ? dateTime.format(new Date(r.finishedAt)) : null,
      r.status === 'late' ? 'ja' : null,
      r.student.active ? 'ja' : 'nein',
    ]
    for (const i of graded) {
      const cell = r.cells[i]
      if (!cell || cell.kind === 'none') row.push(null, 0)
      else row.push(percent(cell.best), cell.attempts)
    }
    out.push(row)
  }
  return out
}

const date = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short' })

/** Jahresübersicht: je Kind Zählungen, ⌀ und je Hausaufgabe Status und Ergebnis */
export function yearRows(
  assignments: readonly YearAssignment[],
  rows: readonly YearRow[],
): Cell[][] {
  const header: Cell[] = [
    'Name',
    'In Kursliste',
    'Erledigt',
    'Verspätet',
    'Fehlt',
    'Offen',
    '⌀ Ergebnis (%)',
  ]
  for (const a of assignments) {
    const label = `${a.title} (Frist ${date.format(new Date(a.dueAt))})`
    header.push(`${label} Status`, `${label} Ergebnis (%)`)
  }
  const out: Cell[][] = [header]
  for (const r of rows) {
    const row: Cell[] = [
      r.student.name,
      r.student.active ? 'ja' : 'nein',
      r.done,
      r.late,
      r.missing,
      r.open,
      percent(r.average),
    ]
    for (const c of r.cells) row.push(STATUS_LABEL[c.status].text, percent(c.score))
    out.push(row)
  }
  return out
}
