import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { personRows, summaryRows, toCsv } from '../../core/csv'
import {
  buildResults,
  levelFor,
  questionRanges,
  type GameResults,
  type Level,
  type QuestionStats,
} from '../../core/results'
import { playedRange } from '../../core/gameFlow'
import { resolveSettings } from '../../core/settings'
import { CONFIDENCE_LABELS, isSureWrong, resultKind } from '../../core/summary'
import { MathText } from '../../math/MathText'
import type { GameResultData } from '../../lib/gameResults'
import { getLogicFor } from '../../questions/logicRegistry'
import { getModule } from '../../questions/registry'
import { Button, Card, ResultBadge, Sticker, type ResultKind } from '../../ui'
import { downloadFile, slugify } from '../library/download'
import styles from './Results.module.css'

const dateFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' })
const points = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 })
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
  const fileBase = `${slugify(game.quizTitle)}-${game.createdAt.slice(0, 10)}`

  return (
    <div className={`${page.wide} fade-in`}>
      <div className={styles.head}>
        <p className={styles.kicker}>
          <Link to="/host/games">← Auswertungen</Link>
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
        {results.notPlayed.length > 0 && (
          <p className={page.muted}>
            Nicht gespielt (zählen nicht): {results.notPlayed.length === 1 ? 'Frage' : 'Fragen'}{' '}
            {questionRanges(results.notPlayed)} von {data.questions.length}
          </p>
        )}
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
          {results.teamRound && <TeamChangeCard results={results} />}
          {results.confidence && <ConfidenceCard results={results} />}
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
        <h2>Diagnose nach Themen{results.teamRound ? ' (Runde 1, allein)' : ''}</h2>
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
              <span
                className="grow-x"
                style={{ width: `${Math.round(t.share * 100)}%` }}
                data-level={t.level}
              />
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
            {s.round2 ? 'Runde 1: ' : ''}
            {percent.format(s.share)} richtig
          </span>
        )}
      </div>
      {s.round2 && (
        <p className={styles.rounds}>
          <span>
            Runde 1 (allein): <strong>{percent.format(s.share ?? 0)}</strong>
          </span>
          <span aria-hidden="true">→</span>
          <span>
            Runde 2 (Team): <strong>{percent.format(s.round2.share)}</strong>
          </span>
          <span>
            · {s.round2.improved} verbessert ({percent.format(s.round2.improved / s.participants)})
            {s.round2.worsened > 0 && ` · ${s.round2.worsened} verschlechtert`}
          </span>
        </p>
      )}
      <MathText block text={s.question.prompt} />
      <p className={styles.small}>
        {s.answered} von {s.participants} haben geantwortet
        {s.fullyCorrect !== null &&
          s.answered > 0 &&
          ` · ${percent.format(s.fullyCorrect)} der Antworten vollständig richtig`}
        {s.avgResponseMs !== null && ` · ⌀ ${seconds.format(s.avgResponseMs / 1000)} s`}
        {s.question.tags?.length ? ` · Themen: ${s.question.tags.join(', ')}` : ''}
      </p>
      {s.sureWrong > 0 && (
        <p className={styles.sureWrong}>
          <strong>{s.sureWrong}× falsch, aber sicher</strong> – Hinweis auf eine Fehlvorstellung
        </p>
      )}
      {s.topMistake && (
        <div className={styles.mistake}>
          <strong>Häufigster Fehler ({s.topMistake.count}×):</strong>{' '}
          <MathText text={s.topMistake.text} />
        </div>
      )}
      {mod && (
        <details className={styles.details}>
          <summary>
            {s.scored ? 'Verteilung und Lösung' : 'Verteilung'}
            {s.round2 ? ' (Runde 2, Runde 1 zum Vergleich)' : ''}
          </summary>
          <div className={styles.reveal}>
            {s.reveal.round1 ? (
              <div className={styles.revealRounds}>
                <section>
                  <h4>Runde 1 · allein</h4>
                  <mod.RevealView
                    question={q}
                    data={q.data}
                    reveal={{
                      ...s.reveal,
                      distribution: s.reveal.round1.distribution,
                      correctShare: s.reveal.round1.correctShare,
                    }}
                    compact
                  />
                </section>
                <section>
                  <h4>Runde 2 · im Team</h4>
                  <mod.RevealView question={q} data={q.data} reveal={s.reveal} compact />
                </section>
              </div>
            ) : (
              <mod.RevealView question={q} data={q.data} reveal={s.reveal} />
            )}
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
                {withPoints && <td className={styles.num}>{points.format(p.score)}</td>}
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
                  const kind2 =
                    cell.correctness2 === undefined
                      ? null
                      : cell.correctness2 === null
                        ? 'none'
                        : resultKind(cell.correctness2)
                  const sure = isSureWrong(cell)
                  const detail = [
                    (kind2 ? 'Runde 1: ' : '') +
                      (kind === 'partial' && cell.correctness !== null
                        ? percent.format(cell.correctness)
                        : c.label),
                    cell.confidence ? CONFIDENCE_LABELS[cell.confidence] : null,
                    kind2
                      ? `Runde 2: ${kind2 === 'none' ? 'keine Antwort' : CELL[kind2].label}`
                      : null,
                    withPoints && cell.points !== null
                      ? `${points.format(cell.points)} Punkte`
                      : null,
                    cell.responseMs !== null ? `${seconds.format(cell.responseMs / 1000)} s` : null,
                    cell.autoSubmitted ? 'nicht abgeschickt, letzter Stand gewertet' : null,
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
                      data-sure-wrong={sure || undefined}
                    >
                      {c.symbol}
                      {sure && <span className={styles.sureMark}>!</span>}
                      {cell.autoSubmitted && <span className={styles.autoMark}>*</span>}
                      {kind2 && (
                        <span className={styles.round2}>
                          →{kind2 === 'none' ? '–' : CELL[kind2].symbol}
                        </span>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.small}>
        ✓ richtig · ½ teilweise richtig · ✗ falsch · – keine Antwort
        {results.teamRound && ' · →✓ Ergebnis in Runde 2 (Team)'}
        {results.confidence && ' · ! falsch, aber sicher'}
        {results.autoSubmitted && ' · * nicht abgeschickt, letzter Stand gewertet'}
      </p>
    </Card>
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
