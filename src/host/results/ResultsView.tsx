import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { personRows, summaryRows, toCsv } from '../../core/csv'
import {
  buildResults,
  levelFor,
  type GameResults,
  type Level,
  type QuestionStats,
} from '../../core/results'
import { resultKind } from '../../core/summary'
import { MathText } from '../../math/MathText'
import type { GameResultData } from '../../lib/gameResults'
import { getLogicFor } from '../../questions/logicRegistry'
import { getModule } from '../../questions/registry'
import { Button, Card, ResultBadge, Sticker, type ResultKind } from '../../ui'
import { downloadFile, slugify } from '../library/download'
import styles from './Results.module.css'

const dateFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' })
const dateTimeFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' })
const percent = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 0 })
const seconds = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })

const LEVEL: Record<Level, { kind: ResultKind; label: string }> = {
  good: { kind: 'correct', label: 'sicher' },
  medium: { kind: 'partial', label: 'teilweise' },
  low: { kind: 'wrong', label: 'Förderbedarf' },
}

const CELL: Record<ResultKind, { symbol: string; label: string }> = {
  correct: { symbol: '✓', label: 'richtig' },
  partial: { symbol: '½', label: 'teilweise richtig' },
  wrong: { symbol: '✗', label: 'falsch' },
}

type Props = {
  data: GameResultData
  onDelete?(): void
  busy?: boolean
}

/** Auswertung eines Spiels (CLAUDE.md 9) – Daten kommen von außen (testbar). */
export function ResultsView({ data, onDelete, busy = false }: Props) {
  const { game } = data
  const results = useMemo(
    () =>
      buildResults({
        questions: data.questions,
        players: data.players,
        teams: data.teams,
        answers: data.answers,
        settings: game.settings,
        logicFor: getLogicFor,
      }),
    [data, game.settings],
  )
  const { settings } = results
  const anonymous = settings.anonymity === 'full'
  const fileBase = `${slugify(game.quizTitle)}-${game.createdAt.slice(0, 10)}`

  return (
    <div className={page.wide}>
      <div className={styles.head}>
        <p className={styles.kicker}>
          <Link to="/host/games">← Vergangene Spiele</Link>
        </p>
        <h1>Auswertung: {game.quizTitle}</h1>
        <p className={page.muted}>
          {dateTimeFormat.format(new Date(game.createdAt))} ·{' '}
          {game.mode === 'team' ? 'Teamspiel' : 'Einzelspiel'} · {results.participants}{' '}
          {results.participants === 1 ? 'Person' : 'Personen'} ·{' '}
          {game.status === 'finished' ? 'beendet' : 'läuft noch'} · wird am{' '}
          {dateFormat.format(new Date(data.expiresAt))} automatisch gelöscht
        </p>
        <div className={styles.stickers}>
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
        <div className={styles.actions}>
          <Button
            onClick={() =>
              downloadFile(`${fileBase}-uebersicht.csv`, toCsv(summaryRows(results)), 'text/csv')
            }
          >
            CSV Übersicht
          </Button>
          {!anonymous && (
            <Button
              tone="paper"
              onClick={() =>
                downloadFile(`${fileBase}-personen.csv`, toCsv(personRows(results)), 'text/csv')
              }
            >
              CSV je Person
            </Button>
          )}
          {onDelete && (
            <Button tone="red-soft" disabled={busy} onClick={onDelete}>
              Spiel löschen
            </Button>
          )}
        </div>
      </div>

      {results.participants === 0 ? (
        <p className={page.muted}>Bei diesem Spiel hat niemand mitgespielt.</p>
      ) : (
        <>
          <TagCard results={results} />
          <section className={page.stack} aria-label="Fragen">
            <h2>Fragen</h2>
            {results.questions.map((s) => (
              <QuestionCard key={s.index} stats={s} />
            ))}
          </section>
          {anonymous ? (
            <p className={page.muted}>
              Dieses Spiel lief vollständig anonym: Es gibt keine Auswertung je Person.
            </p>
          ) : (
            <PersonTable results={results} />
          )}
        </>
      )}
    </div>
  )
}

function TagCard({ results }: { results: GameResults }) {
  if (results.tags.length === 0) return null
  return (
    <Card className={page.stack}>
      <div className={styles.cardHead}>
        <h2>Diagnose nach Themen</h2>
        {results.share !== null && (
          <Sticker tone="yellow" rotate={2}>
            gesamt {percent.format(results.share)} richtig
          </Sticker>
        )}
      </div>
      <ul className={styles.tags}>
        {results.tags.map((t) => (
          <li key={t.tag} data-level={t.level}>
            <span className={styles.tagName}>
              {t.tag}
              <span className={styles.small}>
                {t.questions} {t.questions === 1 ? 'Frage' : 'Fragen'}
              </span>
            </span>
            <span className={styles.bar} aria-hidden="true">
              <span style={{ width: `${Math.round(t.share * 100)}%` }} data-level={t.level} />
            </span>
            <span className={styles.tagShare}>{percent.format(t.share)}</span>
            <ResultBadge kind={LEVEL[t.level].kind} label={LEVEL[t.level].label} />
          </li>
        ))}
      </ul>
      <p className={styles.small}>
        Anteil richtig im Kurs (Teilpunkte anteilig, keine Antwort zählt als falsch): ab 75 %
        sicher, ab 50 % teilweise, darunter Förderbedarf.
      </p>
    </Card>
  )
}

function QuestionCard({ stats: s }: { stats: QuestionStats }) {
  const mod = getModule(s.question.type)
  const q = s.publicQuestion
  return (
    <Card className={styles.question}>
      <div className={styles.cardHead}>
        <h3>
          Frage {s.index + 1} <span className={styles.small}>· {s.typeLabel}</span>
        </h3>
        {s.share !== null && (
          <span className={styles.share} data-level={levelFor(s.share)}>
            {percent.format(s.share)} richtig
          </span>
        )}
      </div>
      <MathText block text={s.question.prompt} />
      <p className={styles.small}>
        {s.answered} von {s.participants} haben geantwortet
        {s.fullyCorrect !== null &&
          s.answered > 0 &&
          ` · ${percent.format(s.fullyCorrect)} der Antworten vollständig richtig`}
        {s.avgResponseMs !== null && ` · ⌀ ${seconds.format(s.avgResponseMs / 1000)} s`}
        {s.question.tags?.length ? ` · Themen: ${s.question.tags.join(', ')}` : ''}
      </p>
      {s.topMistake && (
        <div className={styles.mistake}>
          <strong>Häufigster Fehler ({s.topMistake.count}×):</strong>{' '}
          <MathText text={s.topMistake.text} />
        </div>
      )}
      {mod && (
        <details className={styles.details}>
          <summary>{s.scored ? 'Verteilung und Lösung' : 'Verteilung'}</summary>
          <div className={styles.reveal}>
            <mod.RevealView question={q} data={q.data} reveal={s.reveal} />
          </div>
        </details>
      )}
    </Card>
  )
}

function PersonTable({ results }: { results: GameResults }) {
  const scored = results.questions.filter((s) => s.scored)
  const withTeam = results.players.some((p) => p.team)
  const withPoints = results.settings.scoring
  return (
    <Card className={page.stack}>
      <h2>Ergebnisse je Person</h2>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Spitzname</th>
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
                <th key={s.index} scope="col" title={s.typeLabel} className={styles.qcol}>
                  F{s.index + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {results.players.map((p) => (
              <tr key={p.player.id}>
                <th scope="row">{p.player.nickname}</th>
                {withTeam && <td>{p.team?.name ?? '–'}</td>}
                {withPoints && <td className={styles.num}>{Math.round(p.score)}</td>}
                <td className={styles.num}>
                  {p.correct} / {scored.length}
                </td>
                {scored.map((s) => {
                  const cell = p.cells[s.index]
                  if (!cell) {
                    return (
                      <td key={s.index} className={styles.cell} title="keine Antwort">
                        –
                      </td>
                    )
                  }
                  const kind = resultKind(cell.correctness)
                  const c = CELL[kind]
                  const detail = [
                    kind === 'partial' && cell.correctness !== null
                      ? percent.format(cell.correctness)
                      : c.label,
                    withPoints && cell.points !== null ? `${Math.round(cell.points)} Punkte` : null,
                    cell.responseMs !== null ? `${seconds.format(cell.responseMs / 1000)} s` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                  return (
                    <td
                      key={s.index}
                      className={styles.cell}
                      data-result={kind}
                      title={detail}
                      aria-label={detail}
                    >
                      {c.symbol}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.small}>✓ richtig · ½ teilweise richtig · ✗ falsch · – keine Antwort</p>
    </Card>
  )
}
