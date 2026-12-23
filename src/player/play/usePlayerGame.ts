import { useCallback, useEffect, useRef, useState } from 'react'
import {
  BackendError,
  errorMessage,
  type AnswerRow,
  type GameRow,
  type PlayerBackend,
  type PlayerRow,
  type TeamRow,
} from '../../core/backend'
import { isOlderGame } from '../../core/gameOrder'
import { resultPending } from '../../core/summary'
import { isTeamRound2 } from '../../core/teamRound'
import type { TeamHint } from '../../core/types'

/** Nachladen als Rückfall zu Realtime, solange das Spiel läuft */
export const PLAYER_POLL_MS = 2500

export type PlayerGameState = {
  game: GameRow | null
  me: PlayerRow | null
  /** eigenes Team (Teammodus), null ohne Team */
  team: TeamRow | null
  answers: AnswerRow[]
  /** Fehler, bei dem das Spiel nicht weitergeht (z. B. nicht im Spiel) */
  fatal: string | null
  /** von der Lehrkraft entfernt – endgültig für diese Ansicht */
  kicked: boolean
  /** vorübergehender Hinweis, z. B. „Die Zeit ist abgelaufen.“ */
  notice: string | null
  offline: boolean
  submitting: boolean
  /** eigene Antwort zur aktuellen Frage/Runde */
  current: AnswerRow | null
  /** eigene Antwort zur aktuellen Frage in Runde 1 (Teamrunde: Vorauswahl, Auflösung) */
  round1: AnswerRow | null
  /** Teamrunde, Runde 2: Verteilung im eigenen Team (null ohne Team bzw. noch nicht geladen) */
  teamHint: TeamHint | null
  submit(payload: unknown, confidence?: number | null): Promise<void>
  /** Sicherheitsabfrage zur eigenen Antwort (aktuelle Frage, Runde 1) nachtragen */
  setConfidence(confidence: number): Promise<void>
}

/**
 * Spielzustand am SuS-Gerät. Der Zustand liegt immer in der Datenbank:
 * nach Neuladen, Bildschirmsperre oder Verbindungsabbruch wird er neu eingelesen (CLAUDE.md 3.2).
 */
export function usePlayerGame(backend: PlayerBackend, gameId: string): PlayerGameState {
  const [game, setGame] = useState<GameRow | null>(null)
  const [me, setMe] = useState<PlayerRow | null>(null)
  const [answers, setAnswers] = useState<AnswerRow[]>([])
  const [fatal, setFatal] = useState<string | null>(null)
  const [kicked, setKicked] = useState(false)
  const kickedRef = useRef(false)
  /** endgültige Fehler: entfernt bzw. nicht (mehr) im Spiel */
  const fail = useCallback((code: string, message?: string) => {
    if (code === 'kicked') {
      kickedRef.current = true
      setKicked(true)
    }
    setFatal(message ?? errorMessage(code))
  }, [])
  const [notice, setNotice] = useState<string | null>(null)
  const [offline, setOffline] = useState(
    () => typeof navigator !== 'undefined' && !navigator.onLine,
  )
  const [submitting, setSubmitting] = useState(false)
  /** Nachladen ist fehlgeschlagen (Server nicht erreichbar) */
  const [linkDown, setLinkDown] = useState(false)
  const statusRef = useRef<string | null>(null)

  const refreshMine = useCallback(async () => {
    const [player, mine] = await Promise.all([
      backend.getMyPlayer(gameId),
      backend.getMyAnswers(gameId),
    ])
    setMe(player)
    // nur eigene Antworten (die Lehrkraft im selben Browser dürfte alle lesen)
    setAnswers(player ? mine.filter((a) => a.playerId === player.id) : [])
  }, [backend, gameId])

  const lastJson = useRef<string | null>(null)
  const lastGame = useRef<GameRow | null>(null)
  const acceptGame = useCallback(
    (g: GameRow) => {
      // nach dem Entfernen keine Spielzustände mehr übernehmen
      if (kickedRef.current) return
      // verspätete ältere Stände (Realtime/Nachladen) nicht übernehmen
      if (isOlderGame(g, lastGame.current)) return
      lastGame.current = g
      // unveränderte Zeile (z. B. beim Nachladen) nicht erneut setzen
      const json = JSON.stringify(g)
      if (json === lastJson.current) return
      lastJson.current = json
      const changed = statusRef.current !== `${g.status}:${g.currentIndex}:${g.round}`
      statusRef.current = `${g.status}:${g.currentIndex}:${g.round}`
      setGame(g)
      if (changed) {
        setNotice(null)
        // Ergebnisse/Punkte werden vor dem Wechsel zu 'reveal' geschrieben
        if (g.status !== 'question') void refreshMine().catch(() => undefined)
      }
    },
    [refreshMine],
  )

  const reload = useCallback(async () => {
    try {
      const g = await backend.getGame(gameId)
      await refreshMine()
      acceptGame(g)
      setFatal(null)
      setLinkDown(false)
    } catch (e) {
      if (e instanceof BackendError && e.code === 'network') return setLinkDown(true)
      fail(
        e instanceof BackendError ? e.code : 'unknown',
        e instanceof Error ? e.message : undefined,
      )
    }
  }, [backend, gameId, refreshMine, acceptGame, fail])

  useEffect(() => {
    // erst nach dem Rendern einlesen (Zustand wird asynchron gesetzt)
    void Promise.resolve().then(reload)
    const unsubscribe = backend.subscribeGame(gameId, acceptGame)
    const onOnline = () => {
      setOffline(false)
      void reload()
    }
    const onOffline = () => setOffline(true)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      unsubscribe()
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [backend, gameId, reload, acceptGame])

  // Rückfall, falls Realtime-Ereignisse ausbleiben: Spielzustand regelmäßig abfragen
  const running = game !== null && game.status !== 'finished'
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      backend.getGame(gameId).then(
        (g) => {
          setLinkDown(false)
          acceptGame(g)
          // in der Lobby benennt die Lehrkraft evtl. um → eigenen Namen nachladen
          if (g.status === 'lobby') {
            backend.getMyPlayer(gameId).then(
              (p) => p && setMe(p),
              () => undefined,
            )
          }
        },
        (e: unknown) => {
          const code = e instanceof BackendError ? e.code : 'unknown'
          // entfernt bzw. nicht mehr im Spiel: endgültig
          if (code === 'kicked' || code === 'not_in_game') fail(code)
          // sonst: Server nicht erreichbar → Hinweis zeigen, weiter versuchen
          else setLinkDown(true)
        },
      )
    }, PLAYER_POLL_MS)
    return () => clearInterval(t)
  }, [running, backend, gameId, acceptGame, fail])

  // Teams einmal laden; neu, falls das eigene Team (noch) unbekannt ist
  const [teams, setTeams] = useState<TeamRow[]>([])
  const teamId = me?.teamId ?? null
  const teamKnown = teamId === null || teams.some((t) => t.id === teamId)
  useEffect(() => {
    if (teamKnown || game?.mode !== 'team') return
    let active = true
    backend.listTeams(gameId).then(
      (list) => active && setTeams(list),
      () => undefined,
    )
    return () => {
      active = false
    }
  }, [teamKnown, game?.mode, backend, gameId])
  const team = teams.find((t) => t.id === teamId) ?? null

  const current =
    game && me
      ? (answers.find(
          (a) =>
            a.playerId === me.id && a.questionIndex === game.currentIndex && a.round === game.round,
        ) ?? null)
      : null

  const round1 =
    game && me
      ? (answers.find(
          (a) => a.playerId === me.id && a.questionIndex === game.currentIndex && a.round === 1,
        ) ?? null)
      : null

  // Auflösung ist da, das eigene Ergebnis noch nicht (Nachladen fehlgeschlagen): weiter versuchen
  const waiting =
    game?.status === 'reveal' &&
    game.reveal != null &&
    game.reveal.correctShare !== null &&
    resultPending([current, round1])
  useEffect(() => {
    if (!waiting) return
    const t = setInterval(() => void refreshMine().catch(() => undefined), 1500)
    return () => clearInterval(t)
  }, [waiting, refreshMine])

  // Teamrunde: Verteilung des eigenen Teams zu Beginn von Runde 2 laden (auch nach Neuladen)
  const [teamHint, setTeamHint] = useState<{ key: string; hint: TeamHint | null } | null>(null)
  const hintKey =
    game && game.mode === 'team' && isTeamRound2(game) && me?.teamId
      ? `${game.currentIndex}:${me.teamId}`
      : null
  useEffect(() => {
    if (!hintKey || !game) return
    let active = true
    let tries = 0
    const load = () =>
      backend.getMyTeamHint(game.id, game.currentIndex).then(
        (hint) => {
          if (!active) return
          setTeamHint({ key: hintKey, hint })
          // Host schreibt die Verteilung vor dem Start von Runde 2; zur Sicherheit nachfragen
          if (!hint && tries++ < 3) setTimeout(load, 1000)
        },
        () => active && tries++ < 3 && setTimeout(load, 1500),
      )
    void load()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei neuer Frage/Team
  }, [hintKey, backend])

  const setConfidence = useCallback(
    async (confidence: number) => {
      if (!game || !round1) return
      setAnswers((list) => list.map((a) => (a.id === round1.id ? { ...a, confidence } : a)))
      try {
        await backend.setConfidence(game.id, game.currentIndex, 1, confidence)
      } catch (e) {
        const code = e instanceof BackendError ? e.code : 'unknown'
        setNotice(e instanceof Error ? e.message : errorMessage(code))
        await refreshMine().catch(() => undefined)
      }
    },
    [backend, game, round1, refreshMine],
  )

  const submit = useCallback(
    async (payload: unknown, confidence: number | null = null) => {
      if (!game || !me || submitting) return
      setSubmitting(true)
      setNotice(null)
      try {
        const res = await backend.submitAnswer(
          game.id,
          game.currentIndex,
          game.round,
          payload,
          confidence,
        )
        setAnswers((list) => [
          ...list,
          {
            id: res.answerId,
            playerId: me.id,
            questionIndex: game.currentIndex,
            round: game.round,
            payload,
            confidence,
            responseMs: res.responseMs,
            correctness: null,
            points: null,
            feedback: null,
            autoSubmitted: false,
          },
        ])
      } catch (e) {
        const code = e instanceof BackendError ? e.code : 'unknown'
        if (code === 'already_answered') await refreshMine().catch(() => undefined)
        else if (code === 'kicked' || code === 'not_in_game') fail(code)
        else setNotice(e instanceof Error ? e.message : errorMessage(code))
      } finally {
        setSubmitting(false)
      }
    },
    [backend, game, me, submitting, refreshMine, fail],
  )

  return {
    game,
    me,
    team,
    answers,
    fatal,
    kicked,
    notice,
    offline: offline || linkDown,
    submitting,
    current,
    round1,
    teamHint: teamHint && teamHint.key === hintKey ? teamHint.hint : null,
    submit,
    setConfidence,
  }
}
