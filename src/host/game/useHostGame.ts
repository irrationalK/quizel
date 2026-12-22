import { useCallback, useEffect, useRef, useState } from 'react'
import type { GameRow, HostBackend, PlayerRow, TeamRow } from '../../core/backend'
import { remainingMs, parseServerTimestamp } from '../../core/clock'
import { advance, endGame, skip } from '../../core/hostFlow'
import { isOlderGame } from '../../core/gameOrder'
import type { PartialSettings } from '../../core/settings'
import { joinedDuringRound2 } from '../../core/teamRound'
import { usesCourseList } from '../../core/teams'
import type { BaseQuestion } from '../../core/types'
import { getLogicFor } from '../../questions/logicRegistry'

/** Nach Ablauf noch so lange auf Antworten warten (submit_answer erlaubt +1 s Toleranz). */
export const CLOSE_GRACE_MS = 1000

/** Nachladen als Rückfall zu Realtime (Lobby und laufende Frage) */
export const POLL_MS = 4000

type Options = {
  backend: HostBackend
  gameId: string
  loadQuestions(game: GameRow): Promise<BaseQuestion[]>
  /** Uhrabweichung Server − Gerät */
  offsetMs: number
  now?: () => number
}

export type HostGameState = {
  game: GameRow | null
  questions: BaseQuestion[] | null
  players: PlayerRow[]
  /** Teams des Spiels (leer im Einzelmodus) */
  teams: TeamRow[]
  answerCount: number
  /** Spieler, die in der aktuellen Phase antworten (aktiv; Teamrunde: ohne Beitritt in Runde 2) */
  eligible: PlayerRow[]
  /** IDs der Spieler, die in der aktuellen Frage/Runde schon geantwortet haben */
  answeredIds: Set<string>
  error: string | null
  busy: boolean
  advance(): void
  skip(): void
  /** Quiz vorzeitig beenden (laufende Frage zählt nicht) */
  endGame(): void
  updateSettings(settings: PartialSettings): Promise<void>
  kickPlayer(playerId: string): Promise<void>
  renamePlayer(playerId: string, nickname: string): Promise<void>
  setPlayerTeam(playerId: string, teamId: string | null): Promise<void>
  /** Lobby: Spieler zufällig auf die Teams verteilen */
  shuffleTeams(onlyUnassigned: boolean): Promise<void>
  /** Spiel mit Kursliste: Namen der Liste (sonst leer) */
  rosterCodes: string[]
  /** Namen der Kursliste zuweisen bzw. tauschen */
  assignRosterName(playerId: string, code: string): Promise<{ swappedWith: string | null }>
}

/**
 * Steuerung der Host-Ansicht: lädt Spiel und Quiz, abonniert Änderungen und
 * schließt Fragen automatisch, wenn die Zeit abgelaufen ist oder alle geantwortet haben.
 */
export function useHostGame({
  backend,
  gameId,
  loadQuestions,
  offsetMs,
  now = Date.now,
}: Options): HostGameState {
  const [game, setGame] = useState<GameRow | null>(null)
  const [questions, setQuestions] = useState<BaseQuestion[] | null>(null)
  const [players, setPlayers] = useState<PlayerRow[]>([])
  const [teams, setTeams] = useState<TeamRow[]>([])
  const [rosterCodes, setRosterCodes] = useState<string[]>([])
  // Anzahl gehört zu einer Phase (Frage:Runde) – sonst gilt der Zähler der vorigen Frage
  // kurz weiter und die neue Frage würde sofort als „alle haben geantwortet“ geschlossen
  const [answerTally, setAnswerTally] = useState<{ key: string; playerIds: string[] }>({
    key: '',
    playerIds: [],
  })
  const [error, setError] = useState<string | null>(null)
  /** Fehler beim Nachladen von Spielern/Antworten (z. B. fehlende Rechte) */
  const [syncError, setSyncError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const gameRef = useRef<GameRow | null>(null)
  const questionsRef = useRef<BaseQuestion[] | null>(null)
  const busyRef = useRef(false)
  /** Phase, die schon automatisch geschlossen wurde (verhindert Doppel-Auslösung) */
  const autoClosedRef = useRef<string | null>(null)

  const acceptGame = useCallback((g: GameRow) => {
    // verspätete ältere Stände (Realtime/Nachladen) nicht übernehmen
    if (isOlderGame(g, gameRef.current)) return
    gameRef.current = g
    setGame(g)
  }, [])

  const refreshPlayers = useCallback(async () => {
    try {
      setPlayers(await backend.listPlayers(gameId))
      setSyncError(null)
    } catch (e) {
      setSyncError(`Spielerliste: ${e instanceof Error ? e.message : String(e)}`)
    }
  }, [backend, gameId])

  const refreshAnswers = useCallback(async () => {
    const g = gameRef.current
    if (!g || g.currentIndex < 0) return setAnswerTally({ key: '', playerIds: [] })
    const key = `${g.currentIndex}:${g.round}`
    try {
      const answers = await backend.listAnswers(gameId, g.currentIndex, g.round)
      // nur übernehmen, wenn die Phase inzwischen nicht gewechselt hat
      if (gameRef.current && `${gameRef.current.currentIndex}:${gameRef.current.round}` === key) {
        setAnswerTally({ key, playerIds: answers.map((a) => a.playerId) })
      }
    } catch (e) {
      setSyncError(`Antworten: ${e instanceof Error ? e.message : String(e)}`)
    }
  }, [backend, gameId])

  // Laden und abonnieren
  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const g = await backend.getGame(gameId)
        const qs = await loadQuestions(g)
        if (!active) return
        questionsRef.current = qs
        setQuestions(qs)
        acceptGame(g)
        await Promise.all([refreshPlayers(), refreshAnswers()])
        if (g.mode === 'team') {
          const list = await backend.listTeams(gameId)
          if (active) setTeams(list)
        }
        if (usesCourseList(g.mode, g.settings)) {
          const codes = await backend.listRosterCodes(gameId)
          if (active) setRosterCodes(codes)
        }
      } catch (e) {
        if (active)
          setError(e instanceof Error ? e.message : 'Das Spiel konnte nicht geladen werden.')
      }
    })()
    const unsubs = [
      backend.subscribeGame(gameId, (g) => active && acceptGame(g)),
      backend.subscribePlayers(gameId, () => void refreshPlayers()),
      backend.subscribeAnswers(gameId, () => void refreshAnswers()),
    ]
    return () => {
      active = false
      unsubs.forEach((u) => u())
    }
  }, [backend, gameId, loadQuestions, acceptGame, refreshPlayers, refreshAnswers])

  // Rückfall, falls Realtime-Ereignisse ausbleiben (z. B. Schul-WLAN): regelmäßig nachladen
  const polling = game?.status === 'lobby' || game?.status === 'question'
  useEffect(() => {
    if (!polling) return
    const t = setInterval(() => {
      void refreshPlayers()
      void refreshAnswers()
    }, POLL_MS)
    return () => clearInterval(t)
  }, [polling, refreshPlayers, refreshAnswers])

  // Neue Frage/Runde → Zähler neu einlesen
  const phaseKey = game ? `${game.currentIndex}:${game.round}` : ''
  // nur Antworten aktiver (nicht entfernter) Spieler zählen; wer während Runde 2 der
  // Teamrunde beitritt, ist erst ab der nächsten Frage dabei (CLAUDE.md 6.6)
  const eligible = players.filter((p) => !p.kicked && !(game && joinedDuringRound2(game, p)))
  const eligibleIds = new Set(eligible.map((p) => p.id))
  const answeredIds = new Set(
    answerTally.key === phaseKey ? answerTally.playerIds.filter((id) => eligibleIds.has(id)) : [],
  )
  const answerCount = answeredIds.size
  useEffect(() => {
    void refreshAnswers()
  }, [phaseKey, refreshAnswers])

  const run = useCallback(
    async (step: typeof advance) => {
      const g = gameRef.current
      const qs = questionsRef.current
      if (!g || !qs || busyRef.current) return
      busyRef.current = true
      setBusy(true)
      try {
        acceptGame(await step({ backend, game: g, questions: qs, logicFor: getLogicFor }))
        setError(null)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Das hat nicht geklappt.')
      } finally {
        busyRef.current = false
        setBusy(false)
      }
    },
    [backend, acceptGame],
  )

  const activePlayers = eligible.length

  // Automatisch schließen: Zeit abgelaufen oder alle haben geantwortet (CLAUDE.md 6.1)
  useEffect(() => {
    if (!game || game.status !== 'question' || !questions) return
    const q = questions[game.currentIndex]
    if (!q || !getLogicFor(q).hasAnswer) return
    const key = `${game.currentIndex}:${game.round}`
    const close = () => {
      if (autoClosedRef.current === key) return
      autoClosedRef.current = key
      void run(advance)
    }
    if (activePlayers > 0 && answerCount >= activePlayers) {
      close()
      return
    }
    if (!game.phaseEndsAt) return
    const endsAt = parseServerTimestamp(game.phaseEndsAt) + CLOSE_GRACE_MS
    const timer = setInterval(() => {
      if (remainingMs(endsAt, offsetMs, now()) <= 0) close()
    }, 250)
    return () => clearInterval(timer)
  }, [game, questions, answerCount, activePlayers, offsetMs, now, run])

  const updateSettings = useCallback(
    async (settings: PartialSettings) => {
      await backend.updateSettings(gameId, settings)
      const g = gameRef.current
      if (g) acceptGame({ ...g, settings })
    },
    [backend, gameId, acceptGame],
  )

  const kickPlayer = useCallback(
    async (playerId: string) => {
      await backend.kickPlayer(gameId, playerId)
      await refreshPlayers()
    },
    [backend, gameId, refreshPlayers],
  )

  const renamePlayer = useCallback(
    async (playerId: string, nickname: string) => {
      await backend.renamePlayer(gameId, playerId, nickname)
      await refreshPlayers()
    },
    [backend, gameId, refreshPlayers],
  )

  const setPlayerTeam = useCallback(
    async (playerId: string, teamId: string | null) => {
      // sofort anzeigen, danach mit dem Server abgleichen
      setPlayers((list) => list.map((p) => (p.id === playerId ? { ...p, teamId } : p)))
      try {
        await backend.setPlayerTeam(gameId, playerId, teamId)
      } finally {
        await refreshPlayers()
      }
    },
    [backend, gameId, refreshPlayers],
  )

  const shuffleTeams = useCallback(
    async (onlyUnassigned: boolean) => {
      try {
        await backend.shuffleTeams(gameId, onlyUnassigned)
      } finally {
        await refreshPlayers()
      }
    },
    [backend, gameId, refreshPlayers],
  )

  const assignRosterName = useCallback(
    async (playerId: string, code: string) => {
      try {
        return await backend.assignRosterName(gameId, playerId, code)
      } finally {
        await refreshPlayers()
      }
    },
    [backend, gameId, refreshPlayers],
  )

  return {
    kickPlayer,
    renamePlayer,
    rosterCodes,
    assignRosterName,
    setPlayerTeam,
    shuffleTeams,
    teams,
    game,
    questions,
    players,
    answerCount,
    eligible,
    answeredIds,
    error: error ?? syncError,
    busy,
    advance: () => void run(advance),
    skip: () => void run(skip),
    endGame: () => void run(endGame),
    updateSettings,
  }
}
