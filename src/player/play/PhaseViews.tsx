import type { AnswerRow, GameRow, PlayerRow, TeamRow } from '../../core/backend'
import type { GameSettings } from '../../core/settings'
import { buildSummary, CONFIDENCE_LABELS, resultKind, resultPending } from '../../core/summary'
import type { PublicQuestion, TeamHint } from '../../core/types'
import { MathText } from '../../math/MathText'
import { QuestionMedia } from '../../math/QuestionMedia'
import { getModule } from '../../questions/registry'
import { Animal, Button, Card, CountUp, Loading, ResultBadge, Sticker, SymbolIcon } from '../../ui'
import styles from './Play.module.css'
import { TimeBar } from './TimeBar'

const points = (n: number) => `${Math.round(n).toLocaleString('de-DE')} Punkte`

/** „+820 Punkte“, zählt beim Erscheinen hoch */
function Gain({ value }: { value: number }) {
  return (
    <>
      {value > 0 ? '+' : ''}
      <CountUp value={value} from={0} format={points} />
    </>
  )
}

export function LobbyWait({
  me,
  settings,
  teamMode = false,
  team = null,
}: {
  me: PlayerRow
  settings: GameSettings
  teamMode?: boolean
  team?: TeamRow | null
}) {
  return (
    <div className={styles.center}>
      <h1>Du bist dabei!</h1>
      <Animal kind={me.avatar} size={96} />
      <Sticker tone="yellow" size="lg" rotate={-2} style={{ alignSelf: 'center' }}>
        {me.nickname}
      </Sticker>
      {teamMode &&
        (team ? (
          <TeamBadge team={team} />
        ) : (
          <Card tone="sand" padding="sm">
            Warte, bis die Lehrkraft dich einem Team zuteilt.
          </Card>
        ))}
      <p className={styles.muted}>Schau zum Beamer – gleich geht’s los.</p>
      {settings.anonymity !== 'off' && (
        <Card tone="blue-soft" padding="sm">
          <strong>Anonymes Spiel:</strong> Am Beamer erscheint dein Name nicht.
        </Card>
      )}
    </div>
  )
}

/** „Du bist in Team …“ mit Tier in Teamfarbe */
export function TeamBadge({ team }: { team: TeamRow }) {
  return (
    <div
      className={styles.teamBadge}
      style={{ ['--team' as string]: `var(--${team.color ?? 'sand'})` }}
      aria-live="polite"
    >
      <Animal kind={team.icon} color="var(--paper)" size={48} />
      <span>
        Du bist in Team <strong>{team.name}</strong>
      </span>
    </div>
  )
}

export function AnsweredWait({
  confidence,
  onConfidence,
}: {
  /** Sicherheitsabfrage: bisherige Angabe (null = noch keine) */
  confidence?: number | null
  /** nur wenn die Sicherheitsabfrage aktiv ist */
  onConfidence?: (value: number) => void
}) {
  return (
    <div className={styles.center}>
      <p className={`${styles.bigIcon} pop-strong`} aria-hidden="true">
        <SymbolIcon kind="check" />
      </p>
      <h2>Antwort gespeichert</h2>
      {onConfidence && <ConfidencePicker value={confidence ?? null} onChange={onConfidence} />}
      <p className={styles.muted}>Warte auf die anderen …</p>
    </div>
  )
}

/** Sicherheitsabfrage nach der Antwort (nur Auswertung, keine Punkte) */
function ConfidencePicker({
  value,
  onChange,
  legend = 'Wie sicher bist du?',
}: {
  value: number | null
  onChange(value: number): void
  legend?: string
}) {
  return (
    <fieldset className={styles.confidence}>
      <legend>{legend}</legend>
      <div>
        {[1, 2, 3].map((c) => (
          <Button
            key={c}
            tone={value === c ? 'blue-soft' : 'paper'}
            aria-pressed={value === c}
            onClick={() => onChange(c)}
          >
            {CONFIDENCE_LABELS[c]}
          </Button>
        ))}
      </div>
    </fieldset>
  )
}

/** Teamrunde: Sticker oben – welche Runde zählt wofür */
export function RoundSticker({ round }: { round: number }) {
  return round === 2 ? (
    <Sticker tone="green-soft" rotate={2} className={styles.roundSticker}>
      Runde 2 · im Team · zählt für euer Team
    </Sticker>
  ) : (
    <Sticker tone="blue-soft" rotate={-2} className={styles.roundSticker}>
      Runde 1 · allein · zählt für deine Übersicht
    </Sticker>
  )
}

/** Teamrunde: Übergang vor Runde 2 */
export function TeamTransition({
  team,
  confidence,
  onConfidence,
}: {
  team: TeamRow | null
  /** Sicherheitsabfrage zur Antwort aus Runde 1: bisherige Angabe */
  confidence?: number | null
  /** noch während des Übergangs möglich (z. B. wer als Letzte*r abgegeben hat) */
  onConfidence?: (value: number) => void
}) {
  return (
    <div className={styles.center}>
      <Sticker tone="yellow" size="lg" rotate={-3} style={{ alignSelf: 'center' }}>
        Jetzt im Team!
      </Sticker>
      {team && <TeamBadge team={team} />}
      <p className={styles.muted}>Besprecht euch und antwortet dann gemeinsam neu.</p>
      {onConfidence && (
        <ConfidencePicker
          value={confidence ?? null}
          onChange={onConfidence}
          legend="Runde 1: Wie sicher warst du?"
        />
      )}
    </div>
  )
}

/** Wer während Runde 2 beitritt, ist ab der nächsten Frage dabei */
export function LateJoinWait() {
  return (
    <div className={styles.center}>
      <h2>Gleich geht’s los</h2>
      <p className={styles.muted}>Du bist ab der nächsten Frage dabei.</p>
    </div>
  )
}

/** Teamrunde, Runde 2: Verteilung im eigenen Team (ohne Namen) */
export function TeamHintBox({ hint, alone }: { hint: TeamHint | null; alone: boolean }) {
  if (alone) {
    return (
      <Card tone="yellow-soft" padding="sm" role="status">
        Du bist gerade allein im Team. Prüfe deine Antwort noch einmal.
      </Card>
    )
  }
  if (!hint) return null
  const summary =
    hint.answered === 0
      ? 'In Runde 1 hat in deinem Team niemand geantwortet.'
      : hint.distinct <= 1
        ? 'Ihr seid euch einig.'
        : `Ihr habt ${hint.distinct} verschiedene Antworten.`
  return (
    <Card tone="green-soft" padding="sm" className={styles.teamHint} role="status">
      <strong>{summary}</strong>
      <span className={styles.muted}>
        {' '}
        ({hint.answered} von {hint.members} haben in Runde 1 geantwortet)
      </span>
      {hint.values && hint.values.length > 0 && (
        <ul className={styles.teamValues}>
          {hint.values.map((v) => (
            <li key={v.label}>
              <MathText text={v.label} /> <strong>({v.count}×)</strong>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function QuestionPlay({
  game,
  question,
  me,
  settings,
  offsetMs,
  submitting,
  notice,
  onSubmit,
  initialAnswer = null,
  team = null,
  alone = false,
  onDraft,
  ready = true,
}: {
  game: GameRow
  question: PublicQuestion
  me: PlayerRow
  settings: GameSettings
  offsetMs: number
  submitting: boolean
  notice: string | null
  onSubmit(payload: unknown): void
  /** Teamrunde, Runde 2: eigene Antwort aus Runde 1 */
  initialAnswer?: unknown
  /** Teamrunde, Runde 2: Verteilung im eigenen Team */
  team?: TeamHint | null
  /** Teamrunde, Runde 2: ohne Team bzw. einziges anwesendes Mitglied */
  alone?: boolean
  /** angefangener, nicht abgeschickter Stand (wird beim Schließen gewertet) */
  onDraft?(payload: unknown): void
  /** false, solange ein gespeicherter Stand (Neuladen) noch geladen wird */
  ready?: boolean
}) {
  const teamRound = !!question.teamRound
  const round2 = teamRound && game.round === 2
  const mod = getModule(question.type)
  const showPrompt = settings.showQuestionOnDevice
  return (
    <div className={styles.question}>
      {teamRound && <RoundSticker round={game.round} />}
      <TimeBar endsAt={game.phaseEndsAt} total={question.timeLimit} offsetMs={offsetMs} />
      {round2 && <TeamHintBox hint={team} alone={alone} />}
      {showPrompt ? (
        <MathText block text={question.prompt} className={styles.prompt} />
      ) : (
        <p className={styles.muted}>Die Aufgabe steht am Beamer.</p>
      )}
      {showPrompt && (
        <QuestionMedia media={question.media} variant="device" className={styles.media} />
      )}
      {!ready ? (
        <Loading shape="rows" />
      ) : mod ? (
        <mod.PlayerView
          key={`${question.index}:${game.round}`}
          question={question}
          data={question.data}
          showPrompt={showPrompt}
          shuffleSeed={settings.shuffleOptions ? `${me.id}:${question.id}` : null}
          disabled={submitting}
          onSubmit={onSubmit}
          onDraft={onDraft}
          initialAnswer={initialAnswer ?? null}
          {...(round2 ? { team, submitLabel: 'Bestätigen' } : {})}
        />
      ) : (
        <p>Dieser Aufgabentyp wird auf deinem Gerät noch nicht unterstützt.</p>
      )}
      {notice && (
        <p role="alert" className={styles.notice}>
          {notice}
        </p>
      )}
    </div>
  )
}

export function ClosedWait({
  answered,
  autoSubmitted = false,
  confidence,
  onConfidence,
}: {
  answered: boolean
  /** nicht abgeschickt, letzter Stand übernommen */
  autoSubmitted?: boolean
  /** Sicherheitsabfrage: bisherige Angabe (null = noch keine) */
  confidence?: number | null
  /** Sicherheitsabfrage bis zur Auflösung noch möglich */
  onConfidence?: (value: number) => void
}) {
  return (
    <div className={styles.center}>
      <h2>Abgabe geschlossen</h2>
      <p className={styles.muted}>
        {autoSubmitted
          ? 'Nicht abgeschickt – dein letzter Stand wird gewertet.'
          : answered
            ? 'Deine Antwort ist gespeichert.'
            : 'Du hast keine Antwort abgegeben.'}{' '}
        Gleich kommt die Auflösung.
      </p>
      {answered && onConfidence && (
        <ConfidencePicker value={confidence ?? null} onChange={onConfidence} />
      )}
    </div>
  )
}

/** Hinweis bei der Auflösung: nicht abgeschickt, letzter Stand wurde gewertet */
function AutoSubmittedNote({ rounds }: { rounds: (AnswerRow | null)[] }) {
  if (!rounds.some((a) => a?.autoSubmitted)) return null
  return (
    <p className={styles.autoNote} role="note">
      Nicht abgeschickt – dein letzter Stand wurde gewertet.
    </p>
  )
}

export function RevealPlay({
  game,
  question,
  answer,
  settings,
  round1 = null,
}: {
  game: GameRow
  question: PublicQuestion
  answer: AnswerRow | null
  settings: GameSettings
  /** Teamrunde: eigene Antwort aus Runde 1 (answer = Runde 2) */
  round1?: AnswerRow | null
}) {
  const mod = getModule(question.type)
  const reveal = game.reveal
  const scored = reveal?.correctShare !== null
  const kind = resultKind(answer?.correctness)
  // Status kommt vor dem eigenen Ergebnis an: nicht kurz „Falsch“ zeigen
  if (scored && resultPending([answer, round1])) return <Loading label="Wird ausgewertet …" />
  if (question.teamRound && game.round === 2 && scored) {
    // Rückmeldung bezieht sich auf Runde 1 (eigenes Denken), Punkte auf Runde 2
    const feedback = round1?.feedback ?? null
    return (
      <div className={styles.question}>
        <ul className={styles.rounds}>
          <li>
            <span>Runde 1 (für dich)</span>
            {round1 ? (
              <ResultBadge pop kind={resultKind(round1.correctness)} />
            ) : (
              <em>keine Antwort</em>
            )}
          </li>
          <li>
            <span>Runde 2 (fürs Team)</span>
            {answer ? <ResultBadge pop kind={kind} /> : <em>keine Antwort</em>}
            {answer && settings.scoring && (
              <strong className={styles.roundPoints}>
                <Gain value={answer.points ?? 0} />
              </strong>
            )}
          </li>
        </ul>
        <AutoSubmittedNote rounds={[round1, answer]} />
        {feedback && (
          <Card tone="yellow-soft" padding="sm">
            <MathText block text={feedback} />
          </Card>
        )}
        {settings.showQuestionOnDevice && (
          <MathText block text={question.prompt} className={styles.promptSmall} />
        )}
        {mod && reveal && (
          <mod.RevealView
            question={question}
            data={question.data}
            reveal={reveal}
            myAnswer={(answer ?? round1)?.payload ?? null}
            compact
          />
        )}
        {reveal?.explanation && (
          <Card tone="yellow-soft" padding="sm">
            <strong>Erklärung</strong>
            <MathText block text={reveal.explanation} />
          </Card>
        )}
      </div>
    )
  }
  return (
    <div className={styles.question}>
      <div className={styles.center}>
        {!answer ? (
          <h2>Keine Antwort abgegeben</h2>
        ) : scored ? (
          <ResultBadge pop kind={kind} />
        ) : (
          <h2>Danke für deine Antwort!</h2>
        )}
        {answer && scored && settings.scoring && (
          <p className={styles.points}>
            <Gain value={answer.points ?? 0} />
          </p>
        )}
        <AutoSubmittedNote rounds={[answer]} />
      </div>
      {answer?.feedback && (
        <Card tone="yellow-soft" padding="sm">
          <MathText block text={answer.feedback} />
        </Card>
      )}
      {settings.showQuestionOnDevice && (
        <MathText block text={question.prompt} className={styles.promptSmall} />
      )}
      {mod && reveal && (
        <mod.RevealView
          question={question}
          data={question.data}
          reveal={reveal}
          myAnswer={answer?.payload ?? null}
          compact
        />
      )}
      {reveal?.explanation && (
        <Card tone="yellow-soft" padding="sm">
          <strong>Erklärung</strong>
          <MathText block text={reveal.explanation} />
        </Card>
      )}
    </div>
  )
}

/** Platz des eigenen Teams (Teammodus) */
function TeamPlace({ game, me }: { game: GameRow; me: PlayerRow }) {
  const teams = game.leaderboard?.teams
  if (!teams?.length) return null
  const entry = teams.find((t) => t.teamId === me.teamId)
  if (!entry) {
    return <p className={styles.muted}>Du bist in keinem Team und sammelst keine Teampunkte.</p>
  }
  return (
    <div
      className={styles.teamPlace}
      style={{ ['--team' as string]: `var(--${entry.color ?? 'sand'})` }}
    >
      {entry.icon && <Animal kind={entry.icon} color="var(--paper)" size={48} />}
      <span>
        Team <strong>{entry.name}</strong>
      </span>
      <p className={styles.rank}>
        Platz {entry.rank}
        <span> von {teams.length}</span>
      </p>
      <span>{points(entry.score)}</span>
    </div>
  )
}

export function RankPlay({ game, me }: { game: GameRow; me: PlayerRow }) {
  const board = game.leaderboard
  const rank = board?.ranks[me.id]
  const teamMode = !!board?.teams?.length
  return (
    <div className={styles.center}>
      <h2>Zwischenstand</h2>
      <TeamPlace game={game} me={me} />
      {rank ? (
        <p className={teamMode ? styles.muted : styles.rank}>
          {teamMode ? 'Du: ' : ''}Platz {rank}
          <span> von {board?.playerCount}</span>
        </p>
      ) : null}
      <Sticker tone="green" size="lg" style={{ alignSelf: 'center' }}>
        {points(me.score)}
      </Sticker>
    </div>
  )
}

export function FinishedPlay({
  game,
  me,
  answers,
  settings,
}: {
  game: GameRow
  me: PlayerRow
  answers: AnswerRow[]
  settings: GameSettings
}) {
  const board = game.leaderboard
  const rank = board?.ranks[me.id]
  const summary = board?.questionTags ? buildSummary(board.questionTags, answers) : null
  return (
    <div className={styles.question}>
      <div className={styles.center}>
        <Sticker tone="yellow" size="lg" style={{ alignSelf: 'center' }}>
          geschafft!
        </Sticker>
        {settings.scoring && <TeamPlace game={game} me={me} />}
        {settings.scoring && rank ? (
          <>
            <p className={board?.teams?.length ? styles.muted : styles.rank}>
              {board?.teams?.length ? 'Du: ' : ''}Platz {rank}
              <span> von {board?.playerCount}</span>
            </p>
            <p className={styles.points}>{points(me.score)}</p>
          </>
        ) : null}
      </div>
      {summary && summary.total > 0 && (
        <Card className={styles.summary}>
          <h2>Deine Zusammenfassung</h2>
          <p>
            <strong>
              {summary.correct} von {summary.total}
            </strong>{' '}
            Fragen richtig
          </p>
          <ul className={styles.tagList}>
            {summary.byTag.map((t) => (
              <li key={t.tag}>
                <span>{t.tag}</span>
                <span className={styles.tagBar}>
                  <span className="grow-x" style={{ width: `${(t.correct / t.total) * 100}%` }} />
                </span>
                <strong>
                  {t.correct}/{t.total}
                </strong>
              </li>
            ))}
          </ul>
          {summary.improved.length > 0 && (
            <p className={styles.marker}>
              <Sticker tone="green-soft" rotate={-2}>
                In Runde 2 verbessert
              </Sticker>{' '}
              {questionList(summary.improved)}
            </p>
          )}
          {summary.sureWrong.length > 0 && (
            <p className={styles.marker}>
              <Sticker tone="red-soft" rotate={2}>
                falsch, aber sicher
              </Sticker>{' '}
              {questionList(summary.sureWrong)} – schau dir das noch einmal an.
            </p>
          )}
        </Card>
      )}
    </div>
  )
}

/** „Frage 2, 5“ */
function questionList(indices: readonly number[]) {
  return `${indices.length === 1 ? 'Frage' : 'Fragen'} ${indices.map((i) => i + 1).join(', ')}`
}
