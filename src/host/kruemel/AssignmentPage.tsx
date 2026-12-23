import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { toCsv } from '../../core/csv'
import {
  assignmentPhase,
  assignmentStats,
  assignmentStudentRows,
  assignmentSummaryRows,
  overviewStats,
  scorePercent,
  type KruemelQuestionStats,
  type QuestionCell,
} from '../../core/kruemel'
import { resultKind } from '../../core/summary'
import { deleteAssignment, getAssignment, type AssignmentDetail } from '../../lib/kruemel'
import { getLogicFor } from '../../questions/logicRegistry'
import { Loading, Menu, useConfirm } from '../../ui'
import { usePageTitle } from '../../ui/pageTitle'
import { downloadFile, slugify } from '../library/download'
import lib from '../library/Library.module.css'
import { DetailHead } from '../overview/DetailHead'
import { Diagnosis } from '../overview/Diagnosis'
import { dateTimeFormat } from '../overview/format'
import overview from '../overview/Overview.module.css'
import { QuestionResult } from '../overview/QuestionResult'
import { MarkCell, QuestionHead, ResultTable } from '../overview/ResultTable'
import { ResultTabs, type ResultTab } from '../overview/ResultTabs'
import { deleteQuestion } from './deleteQuestion'
import { StatusBadge } from './StatusBadge'

type Api = {
  getAssignment(id: string): Promise<AssignmentDetail>
  deleteAssignment(id: string): Promise<void>
}
const defaultApi: Api = { getAssignment: (id) => getAssignment(id), deleteAssignment }

const percent = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 0 })

/** Spalten der Tabelle: alle Fragen mit Antwort (Infofolien nicht) */
type Column = { index: number; scored: boolean; title: string }

function columnsOf(detail: AssignmentDetail): Column[] {
  return detail.questions.flatMap((q, index) => {
    try {
      const logic = getLogicFor(q)
      return logic.hasAnswer ? [{ index, scored: logic.scored, title: logic.label }] : []
    } catch {
      return [{ index, scored: true, title: q.prompt }]
    }
  })
}

const RESULT_TEXT = { correct: 'richtig', partial: 'teilweise richtig', wrong: 'falsch' } as const

/** Bester Versuch eines Kindes bei einer Frage */
function Cell({ cell, scored }: { cell: QuestionCell; scored: boolean }) {
  if (cell.kind === 'none') return <MarkCell tone="none" label="nicht bearbeitet" />
  if (!scored) return <MarkCell tone="neutral" label="beantwortet" />
  if (cell.kind === 'open') return <MarkCell tone="open" label="1. Versuch falsch, noch offen" />
  const kind = resultKind(cell.best)
  const second = cell.attempts === 2
  const share = kind === 'partial' ? ` (${scorePercent(cell.best ?? 0)} %)` : ''
  return (
    <MarkCell
      tone={kind}
      label={`${RESULT_TEXT[kind]}${share}${second ? ' im 2. Versuch' : ''}`}
      extra={second && '2.'}
    />
  )
}

/** Übersicht einer Hausaufgabe (#/host/hausaufgaben/:id): Personen, Themen, Fragen */
export function AssignmentPage({ api = defaultApi, now }: { api?: Api; now?: Date }) {
  const { confirm, dialog } = useConfirm()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [at] = useState(() => now ?? new Date())
  const [detail, setDetail] = useState<AssignmentDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<ResultTab>('people')
  usePageTitle(detail && `Hausaufgabe: ${detail.title}`)

  useEffect(() => {
    let active = true
    api.getAssignment(id).then(
      (d) => active && setDetail(d),
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      active = false
    }
  }, [api, id])

  const stats = useMemo(() => (detail ? overviewStats(detail.rows) : null), [detail])
  const columns = useMemo(() => (detail ? columnsOf(detail) : []), [detail])
  const questionStats = useMemo(
    () =>
      detail
        ? assignmentStats({
            questions: detail.questions,
            students: detail.rows.map((r) => r.student),
            attempts: detail.attempts,
            logicFor: getLogicFor,
          })
        : null,
    [detail],
  )

  function download(kind: 'uebersicht' | 'kinder') {
    if (!detail || !questionStats) return
    const rows =
      kind === 'uebersicht'
        ? assignmentSummaryRows(questionStats)
        : assignmentStudentRows(
            detail.questions.map((q) => q.type),
            detail.rows,
          )
    const base = `${slugify(detail.title)}-${slugify(detail.courseName)}`
    downloadFile(`${base}-${kind}.csv`, toCsv(rows), 'text/csv')
  }

  async function onDelete() {
    if (!detail) return
    if (!(await confirm(deleteQuestion(detail.title, detail.courseName)))) return
    setBusy(true)
    try {
      await api.deleteAssignment(detail.id)
      navigate('/host/hausaufgaben')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Löschen fehlgeschlagen.')
      setBusy(false)
    }
  }

  return (
    <div className={`${page.wide} fade-in`} key={detail ? 'detail' : 'loading'}>
      {error && (
        <div role="alert" className={lib.errors}>
          {error}
        </div>
      )}
      {!detail && error && <Link to="/host/hausaufgaben">← Hausaufgaben</Link>}
      {!detail && !error && <Loading label="Lade Hausaufgabe …" />}
      {detail && stats && questionStats && (
        <>
          <DetailHead
            back={{ to: '/host/hausaufgaben', label: 'Hausaufgaben' }}
            title={detail.title}
            meta={
              <>
                <Link to={`/host/hausaufgaben/kurs/${detail.courseListId}`}>
                  {detail.courseName}
                </Link>
                {assignmentPhase(detail.releaseAt, detail.dueAt, at) === 'planned' &&
                  ` · Freigabe ${dateTimeFormat.format(new Date(detail.releaseAt))}`}{' '}
                · Frist {dateTimeFormat.format(new Date(detail.dueAt))} ·{' '}
                <strong>
                  {stats.finished} / {stats.total} erledigt
                </strong>
                {stats.averageScore !== null &&
                  ` · ⌀\u00a0${scorePercent(stats.averageScore)}\u00a0%`}
              </>
            }
            actions={
              <>
                <Menu
                  label="CSV ▾"
                  ariaLabel="CSV herunterladen"
                  items={[
                    { label: 'CSV je Kind', onSelect: () => download('kinder') },
                    { label: 'CSV Übersicht', onSelect: () => download('uebersicht') },
                  ]}
                />
                <Menu
                  label="⋯"
                  ariaLabel="Weitere Aktionen"
                  items={[
                    {
                      label: 'Bearbeiten',
                      onSelect: () => navigate(`/host/hausaufgaben/${detail.id}/bearbeiten`),
                    },
                    {
                      label: 'Löschen',
                      tone: 'danger',
                      disabled: busy,
                      onSelect: () => void onDelete(),
                    },
                  ]}
                />
              </>
            }
          >
            {detail.note && <p className={overview.meta}>Hinweis: {detail.note}</p>}
          </DetailHead>

          {detail.rows.length === 0 ? (
            <p className={page.muted}>
              In diesem Kurs sind noch keine Kinder für Lernkrümel angelegt (Kursliste →
              Lernkrümel-Karten).
            </p>
          ) : (
            <>
              <ResultTabs
                tabs={
                  questionStats.tags.length
                    ? ['people', 'tags', 'questions']
                    : ['people', 'questions']
                }
                value={tab}
                onChange={setTab}
              />
              <div key={tab} className={`${overview.panel} fade-in`}>
                {tab === 'people' && <StudentTable detail={detail} columns={columns} />}
                {tab === 'tags' && (
                  <Diagnosis
                    tags={questionStats.tags}
                    share={questionStats.share}
                    basis=" nach dem besseren von zwei Versuchen (Teilpunkte anteilig, nicht bearbeitet zählt als falsch)"
                  />
                )}
                {tab === 'questions' &&
                  questionStats.questions.map((s) => <Question key={s.index} stats={s} />)}
              </div>
            </>
          )}
        </>
      )}
      {dialog}
    </div>
  )
}

function StudentTable({ detail, columns }: { detail: AssignmentDetail; columns: Column[] }) {
  const cells = detail.rows.flatMap((r) => r.cells)
  const second = cells.some((c) => c.kind === 'closed' && c.attempts === 2)
  const open = cells.some((c) => c.kind === 'open')
  return (
    <ResultTable
      label="Ergebnisse je Kind"
      head={
        <>
          <th scope="col">Name</th>
          <th scope="col">Status</th>
          <th scope="col" className={overview.num}>
            Richtig
          </th>
          {columns.map((c) => (
            <QuestionHead key={c.index} index={c.index} title={c.title} />
          ))}
        </>
      }
      legend={
        <>
          ✓ richtig · ½ teilweise richtig · ✗ falsch · – nicht bearbeitet
          {open && ' · … 1. Versuch falsch, noch offen'}
          {second && ' · 2. im 2. Versuch'}. „Richtig“ ist der Durchschnitt der besten Versuche ohne
          Umfragen; nicht bearbeitete Fragen zählen 0.
        </>
      }
    >
      {detail.rows.map((r) => (
        <tr key={r.student.id} className={r.student.active ? undefined : overview.inactive}>
          <th scope="row">
            {r.student.name}
            {!r.student.active && ' (nicht mehr in der Liste)'}
          </th>
          <td
            title={
              r.finishedAt
                ? `abgeschlossen ${dateTimeFormat.format(new Date(r.finishedAt))}`
                : undefined
            }
          >
            <StatusBadge status={r.status} />
          </td>
          <td className={overview.num}>{r.score === null ? '–' : `${scorePercent(r.score)} %`}</td>
          {columns.map((c) => (
            <Cell key={c.index} cell={r.cells[c.index]} scored={c.scored} />
          ))}
        </tr>
      ))}
    </ResultTable>
  )
}

/** Eine Frage: 1. Versuch und gesamt, häufigster Fehler, aufklappbar Verteilung und Lösung */
function Question({ stats: s }: { stats: KruemelQuestionStats }) {
  return (
    <QuestionResult
      stats={s}
      share={s.bestShare}
      rounds={['1. Versuch', 'Endstand']}
      showDistribution={s.answered > 0}
      facts={[
        `${s.answered} von ${s.participants} haben sie bearbeitet`,
        s.firstShare !== null &&
          `1. Versuch ${percent.format(s.firstShare)} · gesamt ${percent.format(s.bestShare ?? 0)}`,
        s.scored &&
          s.secondTries > 0 &&
          `${s.secondTries}× zweiter Versuch, davon ${s.improved} dann richtig`,
      ]
        .filter(Boolean)
        .join(' · ')}
    />
  )
}
