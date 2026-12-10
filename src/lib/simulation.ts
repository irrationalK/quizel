import { BackendError, type GameRow, type PlayerBackend } from '../core/backend'
import { parseServerTimestamp } from '../core/clock'
import { isOlderGame } from '../core/gameOrder'
import { canonicalKey } from '../core/teamRound'
import type { QuestionType } from '../core/types'
import { getLogic } from '../questions/logicRegistry'

/**
 * Lasttest (CLAUDE.md 12): N simulierte SuS treten einem laufenden Spiel bei und
 * beantworten jede Frage zufällig innerhalb des Zeitfensters. Am Ende wird geprüft,
 * ob alle Antworten angekommen sind und die Punkte stimmen.
 * Unabhängig vom Transport: echtes Supabase (scripts/simulate-players.ts) oder LocalGameServer (Test).
 */
export type SimulationOptions = {
  pin: string
  players: number
  /** eigenes Gerät (eigene anonyme Sitzung) je Spieler */
  createPlayer(index: number): Promise<PlayerBackend> | PlayerBackend
  random?: () => number
  /** aktuelle Serverzeit in ms */
  now?: () => number
  /** Rückfall-Abfrage zusätzlich zu Realtime (wie am Handy) */
  pollMs?: number
  /** Anteil des Zeitfensters, in dem geantwortet wird (Standard 0,8) */
  answerWindow?: number
  /** höchstens so lange nach Fragebeginn antworten (für Tests) */
  maxAnswerDelayMs?: number
  /** Wahrscheinlichkeit, überhaupt zu antworten (Standard 1) */
  answerRate?: number
  /**
   * Eigene Antwort je Frage (z. B. Testmodus mit Trefferquote); ohne Angabe eine
   * Zufallsantwort aus dem öffentlichen Teil
   */
  payloadFor?: (game: GameRow, random: () => number) => unknown
  /**
   * Schlüssel einer Frage-Phase; je Schlüssel antwortet jeder Spieler einmal.
   * Standard „Index:Runde“; der Testmodus nimmt den Phasenbeginn dazu (Springen, Pause).
   */
  phaseKey?: (game: GameRow) => string
  /**
   * Teamrunde (CLAUDE.md 6.6): Wahrscheinlichkeit, sich in Runde 2 der Mehrheit des eigenen
   * Teams aus Runde 1 anzuschließen (Standard 0,6); sonst `correctionFor` bzw. eigene Antwort.
   */
  teamAgreement?: number
  /** Antwort, wenn sich jemand in Runde 2 nicht der Mehrheit anschließt (z. B. richtige Antwort) */
  correctionFor?: (game: GameRow, random: () => number) => unknown
  /** Abbruch (z. B. Strg+C); danach wird trotzdem ausgewertet */
  signal?: AbortSignal
  log?: (line: string) => void
}

export type PhaseStats = {
  index: number
  round: number
  type: QuestionType
  sent: number
  accepted: number
  late: number
  failed: number
}

export type SimulationReport = {
  joined: number
  finished: boolean
  phases: PhaseStats[]
  errors: string[]
  warnings: string[]
  /** nur Teamspiele: simulierte Mitglieder und Punkte je Team */
  teams?: { name: string; members: number; score: number }[]
}

type SimPlayer = {
  no: number
  name: string
  backend: PlayerBackend
  gameId: string
  /** abgeschickte Antworten (index:round) */
  answered: Set<string>
  seen: Set<string>
  last: GameRow | null
  finished: boolean
  stopped: boolean
  teamId: string | null
  /** angenommene Antworten aus Runde 1 je Frage (für die Mehrheit in Runde 2) */
  round1: Map<number, unknown>
}

const LATE = new Set(['time_up', 'question_closed', 'wrong_question', 'joined_late'])

export async function simulatePlayers(options: SimulationOptions): Promise<SimulationReport> {
  const random = options.random ?? Math.random
  const now = options.now ?? Date.now
  const pollMs = options.pollMs ?? 2500
  const answerWindow = options.answerWindow ?? 0.8
  const maxDelay = options.maxAnswerDelayMs ?? Infinity
  const answerRate = options.answerRate ?? 1
  const teamAgreement = options.teamAgreement ?? 0.6
  const log = options.log ?? (() => undefined)

  const report: SimulationReport = {
    joined: 0,
    finished: false,
    phases: [],
    errors: [],
    warnings: [],
  }
  const phases = new Map<string, PhaseStats>()
  const warnOnce = new Set<string>()
  const warn = (msg: string) => {
    if (!warnOnce.has(msg)) report.warnings.push(msg)
    warnOnce.add(msg)
  }
  const timers = new Set<ReturnType<typeof setTimeout>>()
  const cleanups: (() => void)[] = []

  // --- Spiel suchen -------------------------------------------------------
  const first = await options.createPlayer(0)
  const info = await first.lookupGame(options.pin)
  if (!info) {
    report.errors.push(`Zur PIN ${options.pin} gibt es kein laufendes Spiel.`)
    return report
  }
  const roster = info.nicknameMode === 'roster'
  // Kürzel-Liste: Spieler i nimmt das i-te freie Kürzel
  const freeCodes = info.codes.filter((c) => !c.taken).map((c) => c.code)
  if (roster && freeCodes.length < options.players) {
    report.errors.push(
      `Die Kürzel-Liste hat nur ${freeCodes.length} freie Kürzel für ${options.players} Spieler.`,
    )
    return report
  }
  const choose = info.mode === 'team' && info.teamAssignment === 'choose'
  if (choose && info.teams.length === 0) {
    report.errors.push('Das Teamspiel hat keine Teams.')
    return report
  }
  if (!info.joinable) {
    report.errors.push('Das Spiel hat schon begonnen und späte Beitritte sind ausgeschaltet.')
    return report
  }
  log(`Spiel „${info.title}“ gefunden (Status: ${info.status}).`)

  // --- Beitreten (alle gleichzeitig, wie beim Scannen des QR-Codes) -------
  const width = String(options.players).length
  const joinOne = async (i: number): Promise<SimPlayer | null> => {
    try {
      const backend = i === 0 ? first : await options.createPlayer(i)
      const base = `Sim ${String(i + 1).padStart(width, '0')}`
      let code = roster ? freeCodes[i] : null
      for (let attempt = 0; attempt < 4; attempt++) {
        const wanted =
          info.nicknameMode === 'free'
            ? attempt === 0
              ? base
              : `${base}-${Math.floor(random() * 1000)}`
            : null
        // SuS wählen: zufälliges Team
        const teamId = choose ? info.teams[Math.floor(random() * info.teams.length)].id : null
        try {
          const joined = await backend.joinGame(options.pin, wanted, {
            ...(code ? { code } : {}),
            ...(teamId ? { teamId } : {}),
          })
          return {
            no: i + 1,
            name: joined.nickname,
            backend,
            gameId: joined.gameId,
            answered: new Set(),
            seen: new Set(),
            last: null,
            finished: false,
            stopped: false,
            teamId: null,
            round1: new Map(),
          }
        } catch (e) {
          if (e instanceof BackendError && e.code === 'nickname_taken') continue
          if (e instanceof BackendError && e.code === 'code_taken' && roster) {
            // jemand war schneller (z. B. ein echtes Handy): anderes freies Kürzel nehmen
            const fresh = await backend.lookupGame(options.pin)
            const free = fresh?.codes.filter((c) => !c.taken) ?? []
            if (free.length === 0) throw new Error('keine freien Kürzel mehr')
            code = free[Math.floor(random() * free.length)].code
            continue
          }
          throw e
        }
      }
      throw new Error(roster ? 'kein freies Kürzel gefunden' : 'kein freier Name gefunden')
    } catch (e) {
      report.errors.push(`Spieler ${i + 1}: Beitritt fehlgeschlagen – ${message(e)}`)
      return null
    }
  }
  const players = (
    await Promise.all(Array.from({ length: options.players }, (_, i) => joinOne(i)))
  ).filter((p): p is SimPlayer => p !== null)
  report.joined = players.length
  log(`${players.length} von ${options.players} Spielern beigetreten.`)
  if (players.length === 0) return report

  // --- Spielen --------------------------------------------------------------
  let resolveDone!: () => void
  const done = new Promise<void>((r) => (resolveDone = r))
  const checkDone = () => {
    if (players.every((p) => p.finished || p.stopped)) resolveDone()
  }
  options.signal?.addEventListener('abort', () => resolveDone(), { once: true })
  if (options.signal?.aborted) resolveDone()

  const statsFor = (g: GameRow, type: QuestionType) => {
    const key = `${g.currentIndex}:${g.round}`
    let s = phases.get(key)
    if (!s) {
      s = { index: g.currentIndex, round: g.round, type, sent: 0, accepted: 0, late: 0, failed: 0 }
      phases.set(key, s)
      const answers = getLogic(type).hasAnswer ? '' : ' (ohne Antwort)'
      log(`Frage ${g.currentIndex + 1}${g.round > 1 ? `, Runde ${g.round}` : ''} läuft${answers}.`)
    }
    return s
  }

  const answer = async (p: SimPlayer, g: GameRow, stats: PhaseStats, payload: unknown) => {
    if (p.stopped || options.signal?.aborted) return
    stats.sent++
    try {
      await p.backend.submitAnswer(p.gameId, g.currentIndex, g.round, payload, null)
      p.answered.add(`${g.currentIndex}:${g.round}`)
      if (g.round === 1) p.round1.set(g.currentIndex, payload)
      stats.accepted++
    } catch (e) {
      const code = e instanceof BackendError ? e.code : ''
      if (code === 'already_answered') {
        p.answered.add(`${g.currentIndex}:${g.round}`)
        stats.accepted++
      } else if (LATE.has(code)) {
        stats.late++
      } else {
        stats.failed++
        report.errors.push(`${p.name}, Frage ${g.currentIndex + 1}: ${message(e)}`)
      }
    }
  }

  const onGame = (p: SimPlayer, g: GameRow) => {
    if (p.stopped || isOlderGame(g, p.last)) return
    p.last = g
    const q = g.publicQuestion
    if (g.status === 'question' && q && q.index === g.currentIndex) {
      const key = options.phaseKey?.(g) ?? `${g.currentIndex}:${g.round}`
      if (!p.seen.has(key)) {
        p.seen.add(key)
        const stats = statsFor(g, q.type)
        const logic = getLogic(q.type)
        if (logic.hasAnswer && random() < answerRate) {
          const endsAt = g.phaseEndsAt ? parseServerTimestamp(g.phaseEndsAt) : null
          const windowMs = endsAt === null ? 20_000 : Math.max(0, endsAt - now()) * answerWindow
          const delay = random() * Math.min(windowMs, maxDelay)
          const own = () =>
            options.payloadFor ? options.payloadFor(g, random) : logic.randomAnswer(q.data, random)
          const teamRound2 = q.teamRound === true && g.round === 2
          const payload = teamRound2 ? null : own()
          const t = setTimeout(() => {
            timers.delete(t)
            if (!teamRound2) return void answer(p, g, stats, payload)
            void teamPayload(p, g, own).then((chosen) => answer(p, g, stats, chosen))
          }, delay)
          timers.add(t)
        }
      }
    }
    if (g.status === 'finished' && !p.finished) {
      p.finished = true
      checkDone()
    }
  }

  /**
   * Runde 2 der Teamrunde: Verteilung des eigenen Teams lesen, mit den bekannten Antworten
   * der simulierten Teammitglieder vergleichen und der Mehrheit folgen oder sich korrigieren.
   */
  const teamsLoaded = new Map<number, Promise<void>>()
  const teamPayload = async (p: SimPlayer, g: GameRow, own: () => unknown) => {
    const index = g.currentIndex
    try {
      // Teams aller simulierten Spieler einmal je Frage nachlesen (Zuteilung kann sich ändern)
      let loaded = teamsLoaded.get(index)
      if (!loaded) {
        loaded = Promise.all(
          players.map(async (o) => {
            if (o.stopped) return
            try {
              o.teamId = (await o.backend.getMyPlayer(o.gameId))?.teamId ?? null
            } catch {
              // z. B. entfernt: bleibt beim alten Team
            }
          }),
        ).then(() => undefined)
        teamsLoaded.set(index, loaded)
      }
      await loaded
      if (p.teamId) {
        const hint = await p.backend.getMyTeamHint(p.gameId, index)
        const mates = players.filter((o) => o.teamId === p.teamId && o.round1.has(index))
        if (!hint) {
          report.errors.push(`${p.name}, Frage ${index + 1}: Verteilung des Teams fehlt`)
        } else if (hint.answered < mates.length) {
          report.errors.push(
            `${p.name}, Frage ${index + 1}: Verteilung zeigt ${hint.answered} Antworten, ` +
              `bekannt sind ${mates.length}`,
          )
        }
        if (random() < teamAgreement) {
          const majority = majorityOf(mates.map((o) => o.round1.get(index)))
          if (majority !== undefined) return majority
        }
      }
    } catch (e) {
      warn(`Teamverteilung zeitweise nicht lesbar: ${message(e)}`)
    }
    return options.correctionFor ? options.correctionFor(g, random) : own()
  }

  for (const p of players) {
    cleanups.push(p.backend.subscribeGame(p.gameId, (g) => onGame(p, g)))
    const poll = async () => {
      try {
        onGame(p, await p.backend.getGame(p.gameId))
      } catch (e) {
        const code = e instanceof BackendError ? e.code : ''
        if (code === 'kicked' || code === 'not_in_game') {
          warn(`${p.name} wurde aus dem Spiel entfernt.`)
          p.stopped = true
          checkDone()
        } else {
          warn(`Nachladen zeitweise fehlgeschlagen: ${message(e)}`)
        }
      }
    }
    void poll()
    const t = setInterval(() => void poll(), pollMs)
    cleanups.push(() => clearInterval(t))
  }

  await done
  for (const c of cleanups) c()
  for (const t of timers) clearTimeout(t)
  report.finished = players.every((p) => p.finished || p.stopped)
  report.phases = [...phases.values()].sort((a, b) => a.index - b.index || a.round - b.round)
  if (!report.finished) warn('Abgebrochen, bevor das Spiel beendet war.')

  // --- Prüfen ---------------------------------------------------------------
  await Promise.all(
    players
      .filter((p) => !p.stopped)
      .map(async (p) => {
        try {
          const [me, answers] = await Promise.all([
            p.backend.getMyPlayer(p.gameId),
            p.backend.getMyAnswers(p.gameId),
          ])
          if (!me) return report.errors.push(`${p.name}: eigene Spielerzeile fehlt`)
          p.teamId = me.teamId
          const stored = new Set(answers.map((a) => `${a.questionIndex}:${a.round}`))
          const missing = [...p.answered].filter((k) => !stored.has(k))
          if (missing.length > 0) {
            report.errors.push(`${p.name}: ${missing.length} angenommene Antwort(en) fehlen`)
          }
          const ungraded = answers.filter((a) => a.correctness === null).length
          if (ungraded > 0 && report.finished) {
            warn('Nicht alle Antworten wurden ausgewertet (Frage übersprungen?).')
          }
          // apply_results: Spielerpunkte = Summe aller Antwortpunkte, nie negativ
          const expected = Math.max(
            0,
            answers.reduce((sum, a) => sum + (a.points ?? 0), 0),
          )
          if (Math.round(me.score) !== Math.round(expected)) {
            report.errors.push(`${p.name}: Punkte ${me.score}, erwartet ${expected}`)
          }
        } catch (e) {
          report.errors.push(`${p.name}: Prüfung fehlgeschlagen – ${message(e)}`)
        }
      }),
  )
  if (info.mode === 'team') await checkTeams(players, report)
  return report
}

/**
 * Teamspiele: Teampunkte aus der Datenbank (apply_results) mit der Team-Rangliste des
 * Hosts vergleichen und die Teamgrößen festhalten.
 */
async function checkTeams(players: SimPlayer[], report: SimulationReport) {
  const active = players.filter((p) => !p.stopped)
  const probe = active[0]
  if (!probe) return
  try {
    const teams = await probe.backend.listTeams(probe.gameId)
    report.teams = teams.map((t) => ({
      name: t.name,
      members: active.filter((p) => p.teamId === t.id).length,
      score: t.score,
    }))
    const without = active.filter((p) => !teams.some((t) => t.id === p.teamId)).length
    if (without > 0) report.warnings.push(`${without} simulierte Spieler sind in keinem Team.`)
    const board = report.finished ? (await probe.backend.getGame(probe.gameId)).leaderboard : null
    if (!board?.teams) {
      if (report.finished) report.errors.push('Die Team-Rangliste am Ende fehlt.')
      return
    }
    for (const t of teams) {
      const entry = board.teams.find((e) => e.teamId === t.id)
      if (!entry) report.errors.push(`Team ${t.name} fehlt in der Rangliste.`)
      else if (Math.round(entry.score) !== Math.round(t.score)) {
        report.errors.push(
          `Team ${t.name}: Rangliste ${entry.score} Punkte, Datenbank ${t.score} Punkte`,
        )
      }
    }
  } catch (e) {
    report.errors.push(`Teamprüfung fehlgeschlagen – ${message(e)}`)
  }
}

/** häufigste Antwort (gleiche Antworten über `canonicalKey`); bei Gleichstand die erste */
export function majorityOf(payloads: readonly unknown[]): unknown {
  const counts = new Map<string, { payload: unknown; n: number }>()
  for (const payload of payloads) {
    const key = canonicalKey(payload)
    const entry = counts.get(key) ?? { payload, n: 0 }
    entry.n++
    counts.set(key, entry)
  }
  let best: { payload: unknown; n: number } | undefined
  for (const e of counts.values()) if (!best || e.n > best.n) best = e
  return best?.payload
}

function message(e: unknown) {
  return e instanceof Error ? e.message : String(e)
}

/** Ergebnis als lesbarer Text (deutsch) */
export function formatReport(report: SimulationReport): string {
  const lines = ['', '── Ergebnis ──', `Beigetreten: ${report.joined}`]
  for (const s of report.phases) {
    const label = `Frage ${s.index + 1}${s.round > 1 ? ` (Runde ${s.round})` : ''}`
    if (!getLogic(s.type).hasAnswer) {
      lines.push(`${label}: Infofolie`)
      continue
    }
    const extra = [
      s.late > 0 ? `${s.late} zu spät` : '',
      s.failed > 0 ? `${s.failed} Fehler` : '',
    ].filter(Boolean)
    lines.push(
      `${label}: ${s.accepted} Antworten angenommen${extra.length ? `, ${extra.join(', ')}` : ''}`,
    )
  }
  for (const t of report.teams ?? []) {
    lines.push(`Team ${t.name}: ${t.members} simulierte Spieler, ${t.score} Punkte`)
  }
  for (const w of report.warnings) lines.push(`Hinweis: ${w}`)
  for (const e of report.errors) lines.push(`FEHLER: ${e}`)
  lines.push(
    report.errors.length === 0
      ? '✓ Keine Fehler. Vergleiche die Antwortzahlen mit dem Zähler am Beamer.'
      : `✗ ${report.errors.length} Fehler`,
  )
  return lines.join('\n')
}
