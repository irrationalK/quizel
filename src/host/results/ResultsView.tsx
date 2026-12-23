import { useMemo, useState, type ReactNode } from 'react'
import page from '../../app/Page.module.css'
import { personRows, summaryRows, toCsv } from '../../core/csv'
import { playedRange } from '../../core/gameFlow'
import {
  buildResults,
  questionRanges,
  type GameResults,
  type PlayerCell,
  type QuestionStats,
} from '../../core/results'
import { resolveSettings } from '../../core/settings'
import { CONFIDENCE_LABELS, isSureWrong, resultKind } from '../../core/summary'
import { deletionNote } from '../../core/timeLeft'
import type { GameResultData } from '../../lib/gameResults'
import { getLogicFor } from '../../questions/logicRegistry'
import { Button, Card, Menu, Sticker, type ResultKind } from '../../ui'
import { downloadFile, slugify } from '../library/download'
import { DetailHead } from '../overview/DetailHead'
import { Diagnosis } from '../overview/Diagnosis'
import { dateTimeFormat } from '../overview/format'
import styles from '../overview/Overview.module.css'
import { QuestionResult } from '../overview/QuestionResult'
import { MarkCell, QuestionHead, ResultTable } from '../overview/ResultTable'
import { ResultTabs, type ResultTab } from '../overview/ResultTabs'

const points = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 })
const percent = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 0 })
const seconds = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })

const CELL: Record<ResultKind, { symbol: string; label: string }> = {
  correct: { symbol: '✓', label: 'richtig' },
  partial: { symbol: '½', label: 'teilweise richtig' },
  wrong: { symbol: '✗', label: 'falsch' },
}

type Props = {
  data: GameResultData
  onDelete?(): void
  busy?: boolean
  now?: Date
}

/** Auswertung eines Spiels (CLAUDE.md 9) – Daten kommen von außen (testbar). */
export function ResultsView({ data, onDelete, busy = false, now }: Props) {
  const { game } = data
  const [at] = useState(() => now ?? new Date())
  const results = useMemo(
    () =>
      buildResults({
        questions: data.questions,
        players: data.players,
        teams: data.teams,
        answers: data.answers,
        settings: game.settings,
        logicFor: getLogicFor,
        played: playedRange(
          { status: game.status, index: game.currentIndex, round: game.round },
          resolveSettings(game.settings),
          data.questions.length,
        ).has,
      }),
    [data, game],
  )
  const { settings } = results
  const anonymous = settings.anonymity === 'full'
  const tabs: ResultTab[] = [
    ...(anonymous ? [] : ['people' as const]),
    ...(results.tags.length > 0 || results.teamRound || results.confidence
      ? ['tags' as const]
      : []),
    'questions',
  ]
  const [tab, setTab] = useState<ResultTab>(tabs[0])
  const running = game.status !== 'finished'

  const fileBase = `${slugify(game.quizTitle)}-${game.createdAt.slice(0, 10)}`
  const csvSummary = () =>
    downloadFile(`${fileBase}-uebersicht.csv`, toCsv(summaryRows(results)), 'text/csv')
  const csvPeople = () =>
    downloadFile(`${fileBase}-personen.csv`, toCsv(personRows(results)), 'text/csv')

  return (
    <div className={`${page.wide} fade-in`}>
      <DetailHead
        back={{ to: '/host/games', label: 'Auswertungen' }}
        title={game.quizTitle}
        meta={
          <>
            {dateTimeFormat.format(new Date(game.createdAt))} ·{' '}
            {game.mode === 'team' ? 'Teamspiel' : 'Einzelspiel'} · {results.participants}{' '}
            {results.participants === 1 ? 'Person' : 'Personen'}
            {results.share !== null && results.participants > 0 && (
              <>
                {' '}
                · <strong>{percent.format(results.share)} richtig</strong>
              </>
            )}{' '}
            · {deletionNote(data.expiresAt, at)}
          </>
        }
        actions={
          <>
            {anonymous ? (
              <Button tone="paper" onClick={csvSummary}>
                CSV Übersicht
              </Button>
            ) : (
              <Menu
                label="CSV ▾"
                ariaLabel="CSV herunterladen"
                items={[
                  { label: 'CSV je Person', onSelect: csvPeople },
                  { label: 'CSV Übersicht', onSelect: csvSummary },
                ]}
              />
            )}
            {onDelete && (
              <Menu
                label="⋯"
                ariaLabel="Weitere Aktionen"
                items={[{ label: 'Löschen', tone: 'danger', disabled: busy, onSelect: onDelete }]}
              />
            )}
          </>
        }
      >
        {(running || settings.anonymity !== 'off' || !settings.scoring) && (
          <div className={styles.stickers}>
            {running && (
              <Sticker tone="green-soft" rotate={-1}>
                läuft noch
              </Sticker>
            )}
            {settings.anonymity === 'full' && (
              <Sticker tone="blue-soft" rotate={-2}>
                anonym – nur zusammengefasst
              </Sticker>
            )}
            {settings.anonymity === 'beamer' && (
              <Sticker tone="blue-soft" rotate={-2}>
                anonym am Beamer
              </Sticker>
            )}
            {!settings.scoring && (
              <Sticker tone="sand" rotate={2}>
                ohne Punkte
              </Sticker>
            )}
          </div>
        )}
        {results.notPlayed.length > 0 && (
          <p className={styles.meta}>
            Nicht gespielt (zählen nicht): {results.notPlayed.length === 1 ? 'Frage' : 'Fragen'}{' '}
            {questionRanges(results.notPlayed)} von {data.questions.length}
          </p>
        )}
        {anonymous && (
          <p className={styles.meta}>
            Dieses Spiel lief vollständig anonym: Es gibt keine Auswertung je Person.
          </p>
        )}
      </DetailHead>

      {results.participants === 0 ? (
        <p className={page.muted}>Bei diesem Spiel hat niemand mitgespielt.</p>
      ) : (
        <>
          {tabs.length > 1 && <ResultTabs tabs={tabs} value={tab} onChange={setTab} />}
          <div key={tab} className={`${styles.panel} fade-in`}>
            {tab === 'people' && <PersonTable results={results} />}
            {tab === 'tags' && (
              <>
                <Diagnosis
                  title={`Diagnose nach Themen${results.teamRound ? ' (Runde 1, allein)' : ''}`}
                  tags={results.tags}
                  share={results.share}
                  basis=" (Teilpunkte anteilig, keine Antwort zählt als falsch)"
                />
                {results.confidence && <ConfidenceCard results={results} />}
                {results.teamRound && <TeamChangeCard results={results} />}
              </>
            )}
            {tab === 'questions' &&
              results.questions.map((s) => <Question key={s.index} stats={s} />)}
          </div>
        </>
      )}
    </div>
  )
}

function Question({ stats: s }: { stats: QuestionStats }) {
  return (
    <QuestionResult
      stats={s}
      share={s.share}
      sharePrefix={s.round2 ? 'Runde 1: ' : ''}
      rounds={['Runde 1 · allein', 'Runde 2 · im Team']}
      roundsNote=" (Runde 2, Runde 1 zum Vergleich)"
      compare={
        s.round2 && (
          <p className={styles.rounds}>
            <span>
              Runde 1 (allein): <strong>{percent.format(s.share ?? 0)}</strong>
            </span>
            <span aria-hidden="true">→</span>
            <span>
              Runde 2 (Team): <strong>{percent.format(s.round2.share)}</strong>
            </span>
            <span>
              · {s.round2.improved} verbessert ({percent.format(s.round2.improved / s.participants)}
              ){s.round2.worsened > 0 && ` · ${s.round2.worsened} verschlechtert`}
            </span>
          </p>
        )
      }
      facts={[
        `${s.answered} von ${s.participants} haben geantwortet`,
        s.fullyCorrect !== null &&
          s.answered > 0 &&
          `${percent.format(s.fullyCorrect)} der Antworten vollständig richtig`,
        s.avgResponseMs !== null && `⌀ ${seconds.format(s.avgResponseMs / 1000)} s`,
      ]
        .filter(Boolean)
        .join(' · ')}
    >
      {s.sureWrong > 0 && (
        <p className={styles.sureWrong}>
          <strong>{s.sureWrong}× falsch, aber sicher</strong> – Hinweis auf eine Fehlvorstellung
        </p>
      )}
    </QuestionResult>
  )
}

/** Ergebnis einer Person bei einer Frage, mit Teamrunde auch Runde 2 */
function PersonCell({ cell, withPoints }: { cell: PlayerCell; withPoints: boolean }) {
  if (!cell) return <MarkCell tone="none" label="keine Antwort" />
  const kind = resultKind(cell.correctness)
  const kind2 =
    cell.correctness2 === undefined
      ? null
      : cell.correctness2 === null
        ? 'none'
        : resultKind(cell.correctness2)
  const sure = isSureWrong(cell)
  const label = [
    (kind2 ? 'Runde 1: ' : '') +
      (kind === 'partial' && cell.correctness !== null
        ? percent.format(cell.correctness)
        : CELL[kind].label),
    cell.confidence ? CONFIDENCE_LABELS[cell.confidence] : null,
    kind2 ? `Runde 2: ${kind2 === 'none' ? 'keine Antwort' : CELL[kind2].label}` : null,
    withPoints && cell.points !== null ? `${points.format(cell.points)} Punkte` : null,
    cell.responseMs !== null ? `${seconds.format(cell.responseMs / 1000)} s` : null,
    cell.autoSubmitted ? 'nicht abgeschickt, letzter Stand gewertet' : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const extra: ReactNode = [
    sure && '!',
    cell.autoSubmitted && '*',
    kind2 && `→${kind2 === 'none' ? '–' : CELL[kind2].symbol}`,
  ]
    .filter(Boolean)
    .join('')
  return <MarkCell tone={kind} label={label} extra={extra} />
}

function PersonTable({ results }: { results: GameResults }) {
  const scored = results.questions.filter((s) => s.scored)
  const withTeam = results.players.some((p) => p.team)
  const withPoints = results.settings.scoring
  return (
    <ResultTable
      label="Ergebnisse je Person"
      head={
        <>
          <th scope="col">Name</th>
          {withTeam && <th scope="col">Team</th>}
          {withPoints && (
            <th scope="col" className={styles.num}>
              Punkte
            </th>
          )}
          <th scope="col" className={styles.num}>
            Richtig
          </th>
          {scored.map((s) => (
            <QuestionHead key={s.index} index={s.index} title={s.typeLabel} />
          ))}
        </>
      }
      legend={
        <>
          ✓ richtig · ½ teilweise richtig · ✗ falsch · – keine Antwort
          {results.teamRound && ' · →✓ Ergebnis in Runde 2 (Team)'}
          {results.confidence && ' · ! falsch, aber sicher'}
          {results.autoSubmitted && ' · * nicht abgeschickt, letzter Stand gewertet'}
        </>
      }
    >
      {results.players.map((p) => (
        <tr key={p.player.id}>
          <th scope="row">{p.player.nickname}</th>
          {withTeam && <td>{p.team?.name ?? '–'}</td>}
          {withPoints && <td className={styles.num}>{points.format(p.score)}</td>}
          <td
            className={styles.num}
            title={`${p.correct} von ${scored.length} Fragen vollständig richtig`}
          >
            {p.cells.some(Boolean) ? percent.format(p.share) : '–'}
          </td>
          {scored.map((s) => (
            <PersonCell key={s.index} cell={p.cells[s.index]} withPoints={withPoints} />
          ))}
        </tr>
      ))}
    </ResultTable>
  )
}

/** Teamrunde: Wechsel je Team von Runde 1 zu Runde 2 (über alle Fragen) */
function TeamChangeCard({ results }: { results: GameResults }) {
  return (
    <Card className={page.stack}>
      <h2>Teamrunde: Wechsel je Team</h2>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Team</th>
              <th scope="col" className={styles.num}>
                Mitglieder
              </th>
              <th scope="col" className={styles.num}>
                falsch → richtig
              </th>
              <th scope="col" className={styles.num}>
                richtig → falsch
              </th>
            </tr>
          </thead>
          <tbody>
            {results.teams.map((t) => (
              <tr key={t.team.id}>
                <th scope="row">{t.team.name}</th>
                <td className={styles.num}>{t.members}</td>
                <td className={styles.num}>{t.improved}</td>
                <td className={styles.num}>{t.worsened}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.small}>
        Gezählt über alle Fragen: wie oft ein Mitglied in Runde 1 nicht vollständig richtig und in
        Runde 2 richtig lag (bzw. umgekehrt).
      </p>
    </Card>
  )
}

const KIND_LABEL: Record<ResultKind, string> = {
  correct: 'richtig',
  partial: 'teilweise',
  wrong: 'falsch',
}

/** Sicherheitsabfrage: Ergebnis × Angabe (CLAUDE.md 9) */
function ConfidenceCard({ results }: { results: GameResults }) {
  const matrix = results.confidence ?? []
  return (
    <Card className={page.stack}>
      <h2>Sicherheit{results.teamRound ? ' (Runde 1)' : ''}</h2>
      <div className={styles.tableWrap}>
        <table className={styles.table} aria-label="Ergebnis und Sicherheit">
          <thead>
            <tr>
              <th scope="col">Ergebnis</th>
              {[1, 2, 3].map((c) => (
                <th key={c} scope="col" className={styles.num}>
                  {CONFIDENCE_LABELS[c]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.map((row) => (
              <tr key={row.kind}>
                <th scope="row">{KIND_LABEL[row.kind]}</th>
                {row.counts.map((n, i) => (
                  <td
                    key={i}
                    className={styles.num}
                    data-highlight={(row.kind !== 'correct' && i === 0 && n > 0) || undefined}
                  >
                    {n}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.small}>
        Hervorgehoben: falsch bzw. teilweise richtig, aber „sicher“ – Hinweis auf eine
        Fehlvorstellung.
      </p>
    </Card>
  )
}
