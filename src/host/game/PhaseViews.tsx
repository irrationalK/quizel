import type { ReactNode } from 'react'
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
import { AnimatedRanking, type RankingRow } from './AnimatedRanking'
import { SettingsForm } from '../setup/SettingsForm'
import { Countdown } from './Countdown'
import { FitStage } from './FitStage'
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
  if (mod && !mod.hasAnswer) {
    // Infofolie: Titel, Inhalt und Medien – ohne Countdown und Zähler
    return (
      <FitStage>
        <div className={styles.question}>
          <mod.HostView question={question} data={question.data} distribution={null} />
          <div className={question.media ? styles.withMedia : styles.body}>
            <Media q={question} />
            <MathText block text={question.prompt} className={styles.prompt} />
          </div>
        </div>
      </FitStage>
    )
  }
  // Timer und Zähler stehen fest oben rechts, außerhalb des skalierten Inhalts
  return (
    <div className={styles.questionLayout}>
      <FitStage>
        <div className={styles.question}>
          <MathText block text={question.prompt} className={styles.prompt} />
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
          {closed && (
            <p className={styles.note}>Zeit ist um. Die Lösung zeigst du mit „Auflösen“.</p>
          )}
        </div>
      </FitStage>
      <aside className={styles.side}>
        <div className={styles.timerSlot}>
          {!closed && (
            <Countdown endsAt={game.phaseEndsAt} total={question.timeLimit} offsetMs={offsetMs} />
          )}
        </div>
        <div className={styles.answered} aria-live="polite">
          <strong>
            {answerCount} / {playerCount}
          </strong>
          <span>geantwortet</span>
        </div>
      </aside>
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

function teamColor(color: string | null) {
  return `var(--${color ?? 'sand'})`
}

function teamRows(teams: TeamLeaderboardEntry[], teamScoring: 'avg' | 'sum'): RankingRow[] {
  return teams.map((t) => ({
    key: t.teamId,
    rank: t.rank,
    score: t.score,
    previousRank: t.previousRank,
    previousScore: t.previousScore,
    background: teamColor(t.color),
    label: (
      <>
        {t.icon && <Animal kind={t.icon} color="var(--paper)" size="1.4em" />}
        {t.name}
        <span className={styles.teamSize}>
          {t.size} {t.size === 1 ? 'Person' : 'Personen'}
        </span>
      </>
    ),
    unit: teamScoring === 'avg' ? <span className={styles.teamSize}> ⌀</span> : null,
  }))
}

function playerRows(board: Leaderboard): RankingRow[] {
  return board.top.map((e) => ({
    key: e.playerId,
    rank: e.rank,
    score: e.score,
    previousRank: e.previousRank,
    previousScore: e.previousScore,
    label: (
      <>
        <Animal kind={e.avatar} size="1.4em" />
        {e.nickname}
      </>
    ),
  }))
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
        <AnimatedRanking
          label="Team-Rangliste"
          rows={teamRows(board.teams, settings.teamScoring)}
        />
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
      <AnimatedRanking label="Rangliste" rows={playerRows(board)} limit={5} />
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
    const unit = settings.teamScoring === 'avg' ? 'Punkte ⌀' : 'Punkte'
    return (
      <Podium
        entries={board.teams.map((t) => ({
          key: t.teamId,
          rank: t.rank,
          name: t.name,
          icon: t.icon ? <Animal kind={t.icon} color={teamColor(t.color)} size="2.6em" /> : null,
          smallIcon: t.icon ? (
            <Animal kind={t.icon} color={teamColor(t.color)} size="1.2em" />
          ) : null,
          score: `${t.score.toLocaleString('de-DE')} ${unit}`,
          block: teamColor(t.color),
        }))}
      />
    )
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
  return (
    <Podium
      entries={board.top.map((e) => ({
        key: e.playerId,
        rank: e.rank,
        name: e.nickname ?? '',
        icon: <Animal kind={e.avatar} size="2.6em" />,
        smallIcon: <Animal kind={e.avatar} size="1.2em" />,
        score: `${e.score.toLocaleString('de-DE')} Punkte`,
      }))}
    />
  )
}

type PodiumEntry = {
  key: string
  rank: number
  name: string
  icon: ReactNode
  smallIcon: ReactNode
  score: string
  /** Farbe der Stufe (Teams); sonst Gelb/Blau/Rot nach Stufe */
  block?: string
}

/** Zeitpunkte der Einblendung: erst Platz 3, dann 2, dann 1, zum Schluss die übrigen */
const PODIUM_DELAYS = { third: 400, second: 1600, first: 3000, rest: 4600 }

/** Podium: die ersten drei nacheinander (3 – 2 – 1), danach die übrigen als Liste */
function Podium({ entries }: { entries: PodiumEntry[] }) {
  // Reihenfolge auf dem Podium: 2 – 1 – 3; Höhe nach Stufe, Zahl nach Platz (Gleichstand möglich)
  const slots = [
    { entry: entries[1], step: styles.place2, delay: PODIUM_DELAYS.second },
    { entry: entries[0], step: styles.place1, delay: PODIUM_DELAYS.first },
    { entry: entries[2], step: styles.place3, delay: PODIUM_DELAYS.third },
  ]
  const rest = entries.slice(3)
  return (
    <div className={styles.center}>
      <h2>Podium</h2>
      <div className={styles.podium}>
        {slots.map(({ entry: e, step, delay }) =>
          e ? (
            <div
              key={e.key}
              className={`${styles.step} ${step}`}
              style={{ ['--delay' as string]: `${delay}ms` }}
            >
              <div className={styles.stepHead}>
                {e.icon}
                <span className={styles.stepName}>{e.name}</span>
                <span className={styles.stepScore}>{e.score}</span>
              </div>
              <span
                className={styles.stepBlock}
                style={e.block ? { background: e.block } : undefined}
              >
                {e.rank}
              </span>
            </div>
          ) : null,
        )}
      </div>
      {rest.length > 0 && (
        <ol
          className={styles.podiumRest}
          aria-label="Weitere Plätze"
          style={{ ['--delay' as string]: `${PODIUM_DELAYS.rest}ms` }}
        >
          {rest.map((e) => (
            <li key={e.key}>
              <strong>{e.rank}.</strong>
              {e.smallIcon}
              {e.name} · {e.score}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
