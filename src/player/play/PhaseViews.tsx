import type { AnswerRow, GameRow, PlayerRow, TeamRow } from '../../core/backend'
import type { GameSettings } from '../../core/settings'
import { buildSummary, resultKind } from '../../core/summary'
import type { PublicQuestion } from '../../core/types'
import { MathText } from '../../math/MathText'
import { QuestionMedia } from '../../math/QuestionMedia'
import { getModule } from '../../questions/registry'
import { Animal, Card, ResultBadge, Sticker, SymbolIcon } from '../../ui'
import styles from './Play.module.css'
import { TimeBar } from './TimeBar'

const points = (n: number) => `${Math.round(n).toLocaleString('de-DE')} Punkte`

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

export function AnsweredWait() {
  return (
    <div className={styles.center}>
      <p className={styles.bigIcon} aria-hidden="true">
        <SymbolIcon kind="check" />
      </p>
      <h2>Antwort gespeichert</h2>
      <p className={styles.muted}>Warte auf die anderen …</p>
    </div>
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
}: {
  game: GameRow
  question: PublicQuestion
  me: PlayerRow
  settings: GameSettings
  offsetMs: number
  submitting: boolean
  notice: string | null
  onSubmit(payload: unknown): void
}) {
  const mod = getModule(question.type)
  const showPrompt = settings.showQuestionOnDevice
  return (
    <div className={styles.question}>
      <TimeBar endsAt={game.phaseEndsAt} total={question.timeLimit} offsetMs={offsetMs} />
      {showPrompt ? (
        <MathText block text={question.prompt} className={styles.prompt} />
      ) : (
        <p className={styles.muted}>Die Aufgabe steht am Beamer.</p>
      )}
      {showPrompt && (
        <QuestionMedia media={question.media} variant="device" className={styles.media} />
      )}
      {mod ? (
        <mod.PlayerView
          key={`${question.index}:${game.round}`}
          question={question}
          data={question.data}
          showPrompt={showPrompt}
          shuffleSeed={settings.shuffleOptions ? `${me.id}:${question.id}` : null}
          disabled={submitting}
          onSubmit={onSubmit}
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

export function ClosedWait({ answered }: { answered: boolean }) {
  return (
    <div className={styles.center}>
      <h2>Zeit ist um</h2>
      <p className={styles.muted}>
        {answered ? 'Deine Antwort ist gespeichert.' : 'Du hast keine Antwort abgegeben.'} Gleich
        kommt die Auflösung.
      </p>
    </div>
  )
}

export function RevealPlay({
  game,
  question,
  answer,
  settings,
}: {
  game: GameRow
  question: PublicQuestion
  answer: AnswerRow | null
  settings: GameSettings
}) {
  const mod = getModule(question.type)
  const reveal = game.reveal
  const scored = reveal?.correctShare !== null
  const kind = resultKind(answer?.correctness)
  return (
    <div className={styles.question}>
      <div className={styles.center}>
        {!answer ? (
          <h2>Keine Antwort abgegeben</h2>
        ) : scored ? (
          <ResultBadge kind={kind} />
        ) : (
          <h2>Danke für deine Antwort!</h2>
        )}
        {answer && scored && settings.scoring && (
          <p className={styles.points}>
            {(answer.points ?? 0) > 0 ? '+' : ''}
            {points(answer.points ?? 0)}
          </p>
        )}
      </div>
      {answer?.feedback && (
        <Card tone="red-soft" padding="sm">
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
        <Sticker tone="yellow" size="lg">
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
                  <span style={{ width: `${(t.correct / t.total) * 100}%` }} />
                </span>
                <strong>
                  {t.correct}/{t.total}
                </strong>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
