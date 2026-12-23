import { useState, type ReactNode } from 'react'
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
import { useTransitionLeft } from '../../lib/useTransitionLeft'
import { playedRange } from '../../core/gameFlow'
import { levelFor } from '../../core/results'
import { PODIUM_PLACES } from '../../core/scoring'
import { Animal, Button, Card, Sticker } from '../../ui'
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
  onShuffle,
}: {
  game: GameRow
  players: PlayerRow[]
  teams?: TeamRow[]
  onMove?(playerId: string, teamId: string | null): void
  /** Teams zufällig verteilen (Zuteilung „in der Lobby“) */
  onShuffle?(onlyUnassigned: boolean): Promise<void>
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
          <div className={styles.pinRow}>
            <p className={styles.pinLabel}>PIN</p>
            <p className={styles.pin}>{formatPin(game.pin)}</p>
          </div>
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
        {game.mode === 'team' &&
          settings.teamAssignment === 'manual' &&
          onShuffle &&
          active.length > 0 && (
            <ShuffleButtons teams={teams} players={active} onShuffle={onShuffle} />
          )}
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

/** „Teams zufällig verteilen“; danach „Neu mischen“ bzw. Nachzügler ergänzen */
function ShuffleButtons({
  teams,
  players,
  onShuffle,
}: {
  teams: TeamRow[]
  players: PlayerRow[]
  onShuffle(onlyUnassigned: boolean): Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const open = players.filter((p) => !teams.some((t) => t.id === p.teamId)).length
  const none = open === players.length

  async function shuffle(onlyUnassigned: boolean) {
    setBusy(true)
    setError(null)
    try {
      await onShuffle(onlyUnassigned)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verteilen hat nicht geklappt.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.shuffle}>
      {none ? (
        <Button disabled={busy} onClick={() => void shuffle(false)}>
          Teams zufällig verteilen
        </Button>
      ) : (
        <>
          {open > 0 && (
            <Button disabled={busy} onClick={() => void shuffle(true)}>
              {open === 1 ? '1 Person' : `${open} Personen`} ohne Team verteilen
            </Button>
          )}
          <Button tone="paper" disabled={busy} onClick={() => void shuffle(false)}>
            Alle neu mischen
          </Button>
        </>
      )}
      {error && (
        <span role="alert" className={styles.error}>
          {error}
        </span>
      )}
    </div>
  )
}

function Media({ q }: { q: PublicQuestion }) {
  return <QuestionMedia media={q.media} variant="beamer" className={styles.media} />
}

/** Teamrunde, Runde 2: Zähler je Team (Tier mit „3 / 6“), keine Antwortverteilung */
function TeamCounters({
  teams,
  players,
  answeredIds,
}: {
  teams: TeamRow[]
  players: PlayerRow[]
  answeredIds: Set<string>
}) {
  const groups: { key: string; team: TeamRow | null; members: PlayerRow[] }[] = teams.map(
    (team) => ({ key: team.id, team, members: players.filter((p) => p.teamId === team.id) }),
  )
  const without = players.filter((p) => !teams.some((t) => t.id === p.teamId))
  if (without.length > 0) groups.push({ key: 'ohne', team: null, members: without })
  return (
    <ul className={styles.teamCounters} aria-label="Antworten je Team">
      {groups
        .filter((g) => g.members.length > 0)
        .map(({ key, team, members }) => {
          const done = members.filter((p) => answeredIds.has(p.id)).length
          return (
            <li
              key={key}
              className={done === members.length ? styles.teamDone : undefined}
              style={{ ['--team' as string]: teamColor(team?.color ?? null) }}
            >
              {team?.icon && <Animal kind={team.icon} color="var(--paper)" size="1.6em" />}
              <span className={styles.teamName}>{team?.name ?? 'ohne Team'}</span>
              <strong>
                {done} / {members.length}
              </strong>
            </li>
          )
        })}
    </ul>
  )
}

export function QuestionView({
  game,
  question,
  answerCount,
  playerCount,
  offsetMs,
  teams = [],
  players = [],
  answeredIds = new Set(),
}: {
  game: GameRow
  question: PublicQuestion
  answerCount: number
  playerCount: number
  offsetMs: number
  /** Teamrunde: Teams, antwortberechtigte Spieler und wer schon geantwortet hat */
  teams?: TeamRow[]
  players?: PlayerRow[]
  answeredIds?: Set<string>
}) {
  const mod = getModule(question.type)
  const closed = game.status === 'closed'
  const teamRound = !!question.teamRound
  const round2 = teamRound && game.round === 2
  const transitionLeft = useTransitionLeft(
    round2 && game.status === 'question' ? game : null,
    offsetMs,
  )
  if (transitionLeft > 0) {
    return (
      <FitStage>
        <div className={styles.transition}>
          <Sticker tone="yellow" size="lg" rotate={-3}>
            Jetzt im Team!
          </Sticker>
          <p>Besprecht euch und antwortet dann gemeinsam neu.</p>
        </div>
      </FitStage>
    )
  }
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
          {teamRound && !closed && (
            <p className={styles.roundTitle}>
              {round2 ? (
                <Sticker tone="green-soft" size="lg" rotate={-2}>
                  Runde 2 – besprecht euch im Team
                </Sticker>
              ) : (
                <Sticker tone="blue-soft" size="lg" rotate={-2}>
                  Runde 1 – jede*r für sich
                </Sticker>
              )}
            </p>
          )}
          <MathText block text={question.prompt} className={styles.prompt} />
          {round2 && !closed && (
            <TeamCounters teams={teams} players={players} answeredIds={answeredIds} />
          )}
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
            <p className={styles.note}>Abgabe geschlossen. Die Lösung zeigst du mit „Auflösen“.</p>
          )}
        </div>
      </FitStage>
      <aside className={styles.side}>
        <div className={styles.answered} aria-live="polite">
          <strong>
            {answerCount} / {playerCount}
          </strong>
          <span>geantwortet</span>
        </div>
        <div className={styles.timerSlot}>
          {!closed &&
            (game.phaseEndsAt ? (
              <Countdown endsAt={game.phaseEndsAt} total={question.timeLimit} offsetMs={offsetMs} />
            ) : (
              <Sticker tone="sand" rotate={-2}>
                ohne Zeitlimit
              </Sticker>
            ))}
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
          // Grün steht für „richtig“: nur, wenn es der Kurs überwiegend konnte
          <Sticker
            tone={levelFor(reveal.correctShare) === 'good' ? 'green' : 'yellow'}
            size="lg"
            rotate={2}
          >
            {percent.format(reveal.correctShare)} richtig
          </Sticker>
        )}
      </div>
      {reveal.round1 ? (
        // Teamrunde: Effekt der Diskussion – Runde 1 und Runde 2 nebeneinander
        <div className={styles.rounds}>
          <section>
            <h3>
              Runde 1 · allein
              {reveal.round1.correctShare !== null && (
                <span> – {percent.format(reveal.round1.correctShare)} richtig</span>
              )}
            </h3>
            <mod.RevealView
              question={question}
              data={question.data}
              reveal={{
                ...reveal,
                distribution: reveal.round1.distribution,
                correctShare: reveal.round1.correctShare,
              }}
              compact
            />
          </section>
          <section>
            <h3>
              Runde 2 · im Team
              {reveal.correctShare !== null && (
                <span> – {percent.format(reveal.correctShare)} richtig</span>
              )}
            </h3>
            <mod.RevealView question={question} data={question.data} reveal={reveal} compact />
          </section>
        </div>
      ) : (
        <mod.RevealView question={question} data={question.data} reveal={reveal} />
      )}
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
    const range = playedRange(
      { status: game.status, index: game.currentIndex, round: game.round },
      settings,
      questions.length,
    )
    const played = Math.max(0, range.to - range.from + 1)
    return (
      <div className={styles.center}>
        <Sticker tone="yellow" size="lg" style={{ alignSelf: 'center' }}>
          geschafft!
        </Sticker>
        <h2>Das Quiz ist beendet</h2>
        <p className={styles.note}>
          {played} {played === 1 ? 'Frage' : 'Fragen'}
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

/** Höchstens so viele Namen je Stufe, die übrigen als „+ n weitere“ */
const PODIUM_MAX_PER_STEP = 4

/**
 * Podium: Platz 3, 2, 1 nacheinander, danach die übrigen als Liste. Bei Gleichstand stehen
 * mehrere auf derselben Stufe; die Plätze gehen ohne Lücke weiter (1, 1, 2 …).
 */
function Podium({ entries }: { entries: PodiumEntry[] }) {
  const onPlace = (rank: number) => entries.filter((e) => e.rank === rank)
  // Reihenfolge auf dem Podium: 2 – 1 – 3
  const slots = [
    { rank: 2, step: styles.place2, delay: PODIUM_DELAYS.second },
    { rank: 1, step: styles.place1, delay: PODIUM_DELAYS.first },
    { rank: 3, step: styles.place3, delay: PODIUM_DELAYS.third },
  ].map((slot) => ({ ...slot, group: onPlace(slot.rank) }))
  const rest = entries.filter((e) => e.rank > PODIUM_PLACES)
  return (
    <div className={styles.center}>
      <h2>Podium</h2>
      <div className={styles.podium}>
        {slots.map(({ rank, group, step, delay }) => {
          if (group.length === 0) return null
          const shown = group.slice(0, PODIUM_MAX_PER_STEP)
          const more = group.length - shown.length
          const single = group.length === 1
          return (
            <div
              key={rank}
              className={`${styles.step} ${step}`}
              style={{ ['--delay' as string]: `${delay}ms` }}
            >
              <div className={`${styles.stepHead} ${single ? '' : styles.stepShared}`}>
                {shown.map((e) => (
                  <div key={e.key} className={styles.stepPerson}>
                    {single ? e.icon : e.smallIcon}
                    <span className={styles.stepName}>{e.name}</span>
                    {single && <span className={styles.stepScore}>{e.score}</span>}
                  </div>
                ))}
                {more > 0 && <span className={styles.stepScore}>+ {more} weitere</span>}
                {!single && <span className={styles.stepScore}>je {group[0].score}</span>}
              </div>
              <span
                className={styles.stepBlock}
                style={single && group[0].block ? { background: group[0].block } : undefined}
              >
                {rank}
              </span>
            </div>
          )
        })}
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
