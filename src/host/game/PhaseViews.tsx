import type { GameRow, PlayerRow, TeamRow } from '../../core/backend'
import type { GameSettings } from '../../core/settings'
import { resolveSettings, showNamesOnBeamer } from '../../core/settings'
import type {
  BaseQuestion,
  Leaderboard,
  PublicQuestion,
  TeamLeaderboardEntry,
} from '../../core/types'
import { MathText } from '../../math/MathText'
import { QuestionMedia } from '../../math/QuestionMedia'
import { getModule } from '../../questions/registry'
import { Animal, Card, Sticker } from '../../ui'
import { SettingsForm } from '../setup/SettingsForm'
import { Countdown } from './Countdown'
import styles from './HostGame.module.css'
import { JoinQr } from './JoinQr'
import { TeamLobby } from './TeamLobby'
import { displayUrl, formatPin, joinUrl } from './joinUrl'

/** Spiel mit Kürzel-Liste (fest beim Erstellen) */
function usesRoster(game: GameRow) {
  const s = resolveSettings(game.settings)
  return s.nicknameMode === 'roster' || (game.mode === 'team' && s.teamAssignment === 'roster')
}

const percent = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 0 })

export function LobbyView({
  game,
  players,
  settings,
  choice,
  onSettings,
  teams = [],
  onMove,
}: {
  game: GameRow
  players: PlayerRow[]
  teams?: TeamRow[]
  onMove?(playerId: string, teamId: string | null): void
  settings: GameSettings
  /** unaufgelöste Wahl der Lehrkraft (für das Formular) */
  choice: GameSettings
  onSettings(next: GameSettings): void
}) {
  const active = players.filter((p) => !p.kicked)
  const names = showNamesOnBeamer(settings)
  return (
    <div className={styles.lobby}>
      <div className={styles.joinBox}>
        <JoinQr url={joinUrl(game.pin)} className={styles.qr} />
        <div className={styles.joinText}>
          <p>
            Gehe auf <strong>{displayUrl()}</strong>
          </p>
          <p className={styles.pinLabel}>PIN</p>
          <p className={styles.pin}>{formatPin(game.pin)}</p>
        </div>
      </div>
      <div className={styles.lobbyPlayers}>
        <h2>
          {active.length === 0
            ? 'Warte auf Mitspielende …'
            : names
              ? `${active.length} ${active.length === 1 ? 'ist' : 'sind'} dabei`
              : 'Mitspielende'}
        </h2>
        {game.mode === 'team' ? (
          <TeamLobby
            teams={teams}
            players={active}
            showNames={names}
            showUnassigned={settings.teamAssignment === 'manual'}
            onMove={(playerId, teamId) => onMove?.(playerId, teamId)}
          />
        ) : names ? (
          <ul className={styles.nameList}>
            {active.map((p, i) => (
              <li key={p.id} className="pop-in">
                <Sticker
                  tone={(['yellow-soft', 'blue-soft', 'green-soft', 'red-soft'] as const)[i % 4]}
                  rotate={((i * 7) % 5) - 2}
                >
                  <Animal kind={p.avatar} size="1.6em" />
                  {p.nickname}
                </Sticker>
              </li>
            ))}
          </ul>
        ) : (
          active.length > 0 && (
            <p className={styles.bigCount} aria-live="polite">
              {active.length}
            </p>
          )
        )}
        <details className={styles.lobbySettings}>
          <summary>Punkte und Anonymität ändern</summary>
          <SettingsForm
            variant="lobby"
            value={choice}
            onChange={onSettings}
            mode={game.mode}
            rosterLocked={usesRoster(game)}
          />
        </details>
      </div>
    </div>
  )
}

function Media({ q }: { q: PublicQuestion }) {
  return <QuestionMedia media={q.media} variant="beamer" className={styles.media} />
}

export function QuestionView({
  game,
  question,
  answerCount,
  playerCount,
  offsetMs,
}: {
  game: GameRow
  question: PublicQuestion
  answerCount: number
  playerCount: number
  offsetMs: number
}) {
  const mod = getModule(question.type)
  const closed = game.status === 'closed'
  return (
    <div className={styles.question}>
      <div className={styles.promptRow}>
        <MathText block text={question.prompt} className={styles.prompt} />
        <div className={styles.side}>
          {!closed && (
            <Countdown endsAt={game.phaseEndsAt} total={question.timeLimit} offsetMs={offsetMs} />
          )}
          <div className={styles.answered} aria-live="polite">
            <strong>
              {answerCount} / {playerCount}
            </strong>
            <span>geantwortet</span>
          </div>
        </div>
      </div>
      <div className={question.media ? styles.withMedia : styles.body}>
        <Media q={question} />
        {mod && (
          <div className={styles.answerArea}>
            <mod.HostView
              question={question}
              data={question.data}
              distribution={closed ? game.distribution : null}
            />
          </div>
        )}
      </div>
      {closed && <p className={styles.note}>Zeit ist um. Die Lösung zeigst du mit „Auflösen“.</p>}
    </div>
  )
}

export function RevealStage({ game, question }: { game: GameRow; question: PublicQuestion }) {
  const mod = getModule(question.type)
  const reveal = game.reveal
  if (!reveal || !mod) return null
  return (
    <div className={styles.question}>
      <div className={styles.promptRow}>
        <MathText block text={question.prompt} className={styles.promptSmall} />
        {reveal.correctShare !== null && (
          <Sticker tone="green" size="lg" rotate={2}>
            {percent.format(reveal.correctShare)} richtig
          </Sticker>
        )}
      </div>
      <mod.RevealView question={question} data={question.data} reveal={reveal} />
      {reveal.explanation && (
        <Card tone="yellow-soft" className={styles.explanation}>
          <strong>Erklärung</strong>
          <MathText block text={reveal.explanation} />
        </Card>
      )}
    </div>
  )
}

function Ranking({ board, limit }: { board: Leaderboard; limit: number }) {
  return (
    <ol className={styles.ranking}>
      {board.top.slice(0, limit).map((e) => (
        <li key={e.playerId} className="pop-in">
          <span className={styles.rank}>{e.rank}.</span>
          <span className={styles.rankName}>
            <Animal kind={e.avatar} size="1.4em" />
            {e.nickname}
          </span>
          <span className={styles.rankScore}>{e.score.toLocaleString('de-DE')}</span>
        </li>
      ))}
    </ol>
  )
}

function teamColor(color: string | null) {
  return `var(--${color ?? 'sand'})`
}

/** Team-Rangliste: alle Teams, Zeile in Teamfarbe */
function TeamRanking({
  teams,
  teamScoring,
}: {
  teams: TeamLeaderboardEntry[]
  teamScoring: 'avg' | 'sum'
}) {
  return (
    <ol className={`${styles.ranking} ${styles.teamRanking}`} aria-label="Team-Rangliste">
      {teams.map((t) => (
        <li key={t.teamId} className="pop-in" style={{ background: teamColor(t.color) }}>
          <span className={styles.rank}>{t.rank}.</span>
          <span className={styles.rankName}>
            {t.icon && <Animal kind={t.icon} color="var(--paper)" size="1.4em" />}
            {t.name}
            <span className={styles.teamSize}>
              {t.size} {t.size === 1 ? 'Person' : 'Personen'}
            </span>
          </span>
          <span className={styles.rankScore}>
            {t.score.toLocaleString('de-DE')}
            {teamScoring === 'avg' && <span className={styles.teamSize}> ⌀</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}

export function LeaderboardStage({
  board,
  settings,
}: {
  board: Leaderboard
  settings: GameSettings
}) {
  if (board.teams && board.teams.length > 0) {
    return (
      <div className={styles.center}>
        <h2>Zwischenstand</h2>
        <TeamRanking teams={board.teams} teamScoring={settings.teamScoring} />
        {settings.teamScoring === 'avg' && (
          <p className={styles.note}>⌀ = Durchschnitt der Punkte im Team</p>
        )}
      </div>
    )
  }
  if (!showNamesOnBeamer(settings) || board.top.length === 0) {
    return (
      <div className={styles.center}>
        <h2>Zwischenstand</h2>
        <p className={styles.note}>
          Die Rangliste bleibt anonym – deine Platzierung siehst du auf deinem Handy.
        </p>
      </div>
    )
  }
  return (
    <div className={styles.center}>
      <h2>Zwischenstand</h2>
      <Ranking board={board} limit={5} />
    </div>
  )
}

export function FinishedStage({
  game,
  settings,
  questions,
}: {
  game: GameRow
  settings: GameSettings
  questions: BaseQuestion[]
}) {
  const board = game.leaderboard
  if (settings.scoring && board?.teams && board.teams.length > 0) {
    return <TeamPodium teams={board.teams} teamScoring={settings.teamScoring} />
  }
  const podium = settings.scoring && showNamesOnBeamer(settings) && board && board.top.length > 0
  if (!podium) {
    return (
      <div className={styles.center}>
        <Sticker tone="yellow" size="lg">
          geschafft!
        </Sticker>
        <h2>Das Quiz ist beendet</h2>
        <p className={styles.note}>
          {questions.length} {questions.length === 1 ? 'Frage' : 'Fragen'}
          {board ? ` · ${board.playerCount} Mitspielende` : ''}. Deine Zusammenfassung steht auf
          deinem Handy.
        </p>
      </div>
    )
  }
  const top = board.top.slice(0, 3)
  // Reihenfolge auf dem Podium: 2 – 1 – 3; Höhe nach Stufe, Zahl nach Platz (Gleichstand möglich)
  const slots = [
    { entry: top[1], step: styles.place2 },
    { entry: top[0], step: styles.place1 },
    { entry: top[2], step: styles.place3 },
  ]
  return (
    <div className={styles.center}>
      <h2>Podium</h2>
      <div className={styles.podium}>
        {slots.map(({ entry: e, step }) =>
          e ? (
            <div key={e.playerId} className={`${styles.step} ${step} pop-in`}>
              <Animal kind={e.avatar} size="2.6em" />
              <span className={styles.stepName}>{e.nickname}</span>
              <span className={styles.stepScore}>{e.score.toLocaleString('de-DE')} Punkte</span>
              <span className={styles.stepBlock}>{e.rank}</span>
            </div>
          ) : null,
        )}
      </div>
    </div>
  )
}

/** Team-Podium: die ersten drei Teams, darunter die übrigen */
function TeamPodium({
  teams,
  teamScoring,
}: {
  teams: TeamLeaderboardEntry[]
  teamScoring: 'avg' | 'sum'
}) {
  const slots = [
    { entry: teams[1], step: styles.place2 },
    { entry: teams[0], step: styles.place1 },
    { entry: teams[2], step: styles.place3 },
  ]
  const rest = teams.slice(3)
  const unit = teamScoring === 'avg' ? 'Punkte ⌀' : 'Punkte'
  return (
    <div className={styles.center}>
      <h2>Podium</h2>
      <div className={styles.podium}>
        {slots.map(({ entry: t, step }) =>
          t ? (
            <div key={t.teamId} className={`${styles.step} ${step} pop-in`}>
              {t.icon && <Animal kind={t.icon} color={teamColor(t.color)} size="2.6em" />}
              <span className={styles.stepName}>{t.name}</span>
              <span className={styles.stepScore}>
                {t.score.toLocaleString('de-DE')} {unit}
              </span>
              <span className={styles.stepBlock} style={{ background: teamColor(t.color) }}>
                {t.rank}
              </span>
            </div>
          ) : null,
        )}
      </div>
      {rest.length > 0 && (
        <ol className={styles.podiumRest} aria-label="Weitere Teams">
          {rest.map((t) => (
            <li key={t.teamId}>
              <strong>{t.rank}.</strong>
              {t.icon && <Animal kind={t.icon} color={teamColor(t.color)} size="1.2em" />}
              {t.name} · {t.score.toLocaleString('de-DE')}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
