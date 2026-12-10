/** CSV-Export der Auswertung (CLAUDE.md 9): Trennzeichen „;“, UTF-8 mit BOM für Excel. */
import type { GameResults } from './results'
import { CONFIDENCE_LABELS } from './summary'

export type Cell = string | number | null | undefined

const LEVEL_TEXT = { good: 'sicher', medium: 'teilweise', low: 'Förderbedarf' } as const

function formatNumber(value: number, digits = 2) {
  const rounded = Number(value.toFixed(digits))
  return String(rounded).replace('.', ',')
}

function escapeCell(cell: Cell): string {
  if (cell == null) return ''
  if (typeof cell === 'number') return Number.isFinite(cell) ? formatNumber(cell) : ''
  let text = cell
  // Formeln in Tabellenprogrammen verhindern (Spitznamen sind Eingaben der SuS)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  if (/[;"\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`
  return text
}

export function toCsv(rows: readonly (readonly Cell[])[]): string {
  return '﻿' + rows.map((r) => r.map(escapeCell).join(';')).join('\r\n') + '\r\n'
}

const percent = (share: number | null) => (share == null ? null : Math.round(share * 100))
const seconds = (ms: number | null) => (ms == null ? null : Math.round(ms / 100) / 10)

/** Zusammengefasst: je Frage und je Thema (auch bei voller Anonymität) */
export function summaryRows(results: GameResults): Cell[][] {
  const teamRound = results.teamRound
  const withConfidence = results.confidence !== null
  const header: Cell[] = ['Frage', 'Typ', 'Aufgabe', 'Themen', 'Antworten', 'Teilnehmende']
  // mit Teamrunde: Runde 1 (allein) und Runde 2 (Team) getrennt
  header.push(teamRound ? 'Richtig Runde 1 (%)' : 'Richtig (%)')
  if (teamRound) header.push('Richtig Runde 2 (%)', 'Verbessert', 'Verschlechtert')
  header.push('⌀ Zeit (s)', 'Häufigster Fehler', 'Anzahl')
  if (withConfidence) header.push('Falsch, aber sicher')
  const rows: Cell[][] = [header]
  for (const s of results.questions) {
    const row: Cell[] = [
      s.index + 1,
      s.typeLabel,
      s.question.prompt,
      (s.question.tags ?? []).join(', '),
      s.answered,
      s.participants,
      percent(s.share),
    ]
    if (teamRound) {
      row.push(
        s.round2 ? percent(s.round2.share) : null,
        s.round2?.improved ?? null,
        s.round2?.worsened ?? null,
      )
    }
    row.push(seconds(s.avgResponseMs), s.topMistake?.text ?? null, s.topMistake?.count ?? null)
    if (withConfidence) row.push(s.scored ? s.sureWrong : null)
    rows.push(row)
  }
  if (teamRound) {
    rows.push([])
    rows.push(['Team', 'Mitglieder', 'Falsch → richtig', 'Richtig → falsch'])
    for (const t of results.teams) rows.push([t.team.name, t.members, t.improved, t.worsened])
  }
  rows.push([])
  rows.push(['Thema', 'Fragen', 'Richtig (%)', 'Einschätzung'])
  for (const t of results.tags) {
    rows.push([t.tag, t.questions, percent(t.share), LEVEL_TEXT[t.level]])
  }
  return rows
}

/** Je Person: Zeilen = Spieler, je Frage Anteil richtig, Punkte und Zeit */
export function personRows(results: GameResults): Cell[][] {
  const withPoints = results.settings.scoring
  const header: Cell[] = ['Spitzname', 'Team']
  if (withPoints) header.push('Punkte')
  header.push('Richtig (Anzahl)', 'Bewertete Fragen', 'Richtig (%)')
  for (const s of results.questions) {
    if (!s.scored) continue
    const n = s.index + 1
    header.push(results.teamRound ? `F${n} Runde 1 richtig (%)` : `F${n} richtig (%)`)
    if (results.teamRound) header.push(`F${n} Runde 2 richtig (%)`)
    if (withPoints) header.push(`F${n} Punkte`)
    header.push(`F${n} Zeit (s)`)
    if (results.confidence) header.push(`F${n} Sicherheit`)
    if (results.autoSubmitted) header.push(`F${n} automatisch übernommen`)
  }
  const scoredCount = results.questions.filter((s) => s.scored).length
  const rows: Cell[][] = [header]
  for (const p of results.players) {
    const row: Cell[] = [p.player.nickname, p.team?.name ?? null]
    if (withPoints) row.push(p.score)
    row.push(p.correct, scoredCount, percent(p.share))
    for (const s of results.questions) {
      if (!s.scored) continue
      const cell = p.cells[s.index]
      row.push(cell ? percent(cell.correctness) : null)
      if (results.teamRound) row.push(cell ? percent(cell.correctness2 ?? null) : null)
      if (withPoints) row.push(cell?.points ?? null)
      row.push(cell ? seconds(cell.responseMs) : null)
      if (results.confidence) {
        row.push(cell?.confidence ? CONFIDENCE_LABELS[cell.confidence] : null)
      }
      if (results.autoSubmitted) row.push(cell?.autoSubmitted ? 'ja' : null)
    }
    rows.push(row)
  }
  return rows
}
