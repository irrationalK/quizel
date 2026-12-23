/**
 * Spiel-Backend im Speicher (CLAUDE.md 3.2a): verhält sich wie die RPCs in Supabase,
 * braucht aber keine Datenbank. Für Tests und den Testmodus im Editor.
 */
import {
  BackendError,
  cleanNickname,
  type AnswerResult,
  type AnswerRow,
  type GameRow,
  type HostBackend,
  type JoinResult,
  type LobbyInfo,
  type PhaseChange,
  type PlayerBackend,
  type PlayerRow,
  type TeamRow,
  type Unsubscribe,
} from '../core/backend'
import type { TeamHint } from '../core/types'
import { generateNickname } from '../core/names'
import { teamScore } from '../core/scoring'
import { resolveSettings, type PartialSettings } from '../core/settings'
import {
  CODE_MAX,
  MAX_TEAMS_PER_GAME,
  MIN_TEAMS,
  TEAM_NAME_MAX,
  cleanText,
  usesCourseList,
  type GameSetup,
} from '../core/teams'

type StoredQuiz = { id: string; title: string; questionCount: number }

type Options = {
  now?: () => number
  random?: () => number
}

let counter = 0
const newId = (prefix: string) =>
  `${prefix}-${(++counter).toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export class LocalGameServer {
  private readonly now: () => number
  private readonly random: () => number
  private quizzes = new Map<string, StoredQuiz>()
  private games = new Map<string, GameRow>()
  private players = new Map<string, PlayerRow & { userId: string }>()
  private answers = new Map<string, AnswerRow & { gameId: string }>()
  private teams = new Map<string, TeamRow>()
  /** Kürzel-Liste je Spiel: Kürzel → Team (oder null im Einzelmodus) */
  private rosters = new Map<string, Map<string, string | null>>()
  /** Teamrunde: Verteilung aus Runde 1 je „Spiel:Frage:Team“ (wie Tabelle team_round_hints) */
  private teamHints = new Map<string, TeamHint>()
  /** nicht abgeschickte Stände je „Spiel:Spieler:Frage:Runde“ (wie Tabelle answer_drafts) */
  private drafts = new Map<string, unknown>()
  private gameListeners = new Map<string, Set<(g: GameRow) => void>>()
  private playerListeners = new Map<string, Set<() => void>>()
  private answerListeners = new Map<string, Set<() => void>>()

  constructor(options: Options = {}) {
    this.now = options.now ?? Date.now
    this.random = options.random ?? Math.random
  }

  addQuiz(title: string, questionCount: number): string {
    const id = newId('quiz')
    this.quizzes.set(id, { id, title, questionCount })
    return id
  }

  // ---------------------------------------------------------------------------
  // Host
  // ---------------------------------------------------------------------------

  readonly host: HostBackend = {
    createGame: async (quizId, settings, setup: GameSetup = { mode: 'single' }) => {
      const quiz = this.quizzes.get(quizId)
      if (!quiz) throw new BackendError('quiz_not_found')
      const { teams, roster } = this.checkSetup(settings, setup)
      const id = newId('game')
      let pin: string
      do {
        pin = String(Math.floor(this.random() * 1_000_000)).padStart(6, '0')
      } while ([...this.games.values()].some((g) => g.pin === pin && g.status !== 'finished'))
      this.games.set(id, {
        id,
        pin,
        quizId,
        quizTitle: quiz.title,
        mode: setup.mode,
        settings,
        status: 'lobby',
        currentIndex: -1,
        round: 1,
        questionCount: quiz.questionCount,
        publicQuestion: null,
        reveal: null,
        distribution: null,
        leaderboard: null,
        phaseStartedAt: null,
        phaseEndsAt: null,
        createdAt: this.iso(),
      })
      const teamIds = teams.map((t, sort) => {
        const team: TeamRow = { id: newId('team'), gameId: id, ...t, sort, score: 0 }
        this.teams.set(team.id, team)
        return team.id
      })
      if (roster) {
        this.rosters.set(
          id,
          new Map(
            roster.map(([code, teamIndex]) => [
              code,
              teamIndex == null ? null : teamIds[teamIndex],
            ]),
          ),
        )
      }
      return { gameId: id, pin }
    },

    getGame: async (gameId) => this.copy(this.requireGame(gameId)),

    listTeams: async (gameId) => this.teamsOf(gameId).map((t) => ({ ...t })),

    updateSettings: async (gameId, settings) => {
      const g = this.requireGame(gameId)
      g.settings = settings
      this.emitGame(g)
    },

    kickPlayer: async (gameId, playerId) => {
      const p = this.players.get(playerId)
      if (!p || p.gameId !== gameId) throw new BackendError('forbidden')
      this.kick(playerId)
    },

    renamePlayer: async (gameId, playerId, nickname) => {
      const p = this.players.get(playerId)
      if (!p || p.gameId !== gameId) throw new BackendError('forbidden')
      const name = cleanNickname(nickname)
      if (!name) throw new BackendError('nickname_invalid')
      const taken = [...this.players.values()].some(
        (o) => o.gameId === gameId && o.id !== playerId && o.nickname === name,
      )
      if (taken) throw new BackendError('nickname_taken')
      p.nickname = name
      this.emit(this.playerListeners, gameId)
    },

    listRosterCodes: async (gameId) => {
      const g = this.games.get(gameId)
      if (!g || !usesCourseList(g.mode, g.settings)) return []
      return [...(this.rosters.get(gameId)?.keys() ?? [])].sort((a, b) => a.localeCompare(b, 'de'))
    },

    assignRosterName: async (gameId, playerId, rawCode) => {
      const g = this.games.get(gameId)
      if (!g) throw new BackendError('forbidden')
      if (!usesCourseList(g.mode, g.settings)) throw new BackendError('not_roster')
      const code = cleanText(rawCode)
      if (!this.rosters.get(gameId)?.has(code)) throw new BackendError('code_invalid')
      const p = this.players.get(playerId)
      if (!p || p.gameId !== gameId) throw new BackendError('player_not_found')
      if (p.nickname === code) return { swappedWith: null }
      const other = [...this.players.values()].find(
        (o) => o.gameId === gameId && o.id !== playerId && o.nickname === code,
      )
      if (other) other.nickname = p.nickname
      p.nickname = code
      this.emit(this.playerListeners, gameId)
      return { swappedWith: other?.id ?? null }
    },

    setPlayerTeam: async (gameId, playerId, teamId) => {
      const p = this.players.get(playerId)
      if (!p || p.gameId !== gameId) throw new BackendError('forbidden')
      if (teamId !== null && this.teams.get(teamId)?.gameId !== gameId) {
        throw new BackendError('team_invalid')
      }
      p.teamId = teamId
      this.emit(this.playerListeners, gameId)
    },

    shuffleTeams: async (gameId, onlyUnassigned = false) => {
      const g = this.requireGame(gameId)
      if (g.mode !== 'team' || g.status !== 'lobby') throw new BackendError('not_in_lobby')
      const active = [...this.players.values()].filter((p) => p.gameId === gameId && !p.kicked)
      if (!onlyUnassigned) for (const p of active) p.teamId = null
      const open = active
        .filter((p) => p.teamId === null)
        .map((p) => ({ p, r: this.random() }))
        .sort((a, b) => a.r - b.r)
      for (const { p } of open) p.teamId = this.smallestTeam(gameId)
      this.emit(this.playerListeners, gameId)
    },

    listPlayers: async (gameId) =>
      [...this.players.values()].filter((p) => p.gameId === gameId).map((p) => this.playerOut(p)),

    listAnswers: async (gameId, index, round) =>
      [...this.answers.values()]
        .filter((a) => a.gameId === gameId && a.questionIndex === index && a.round === round)
        .map((a) => this.answerOut(a)),

    startPhase: async (gameId, change: PhaseChange) => {
      const g = this.requireGame(gameId)
      if (g.status === 'finished' && change.status !== 'finished')
        throw new BackendError('game_finished')
      if (change.index < -1 || change.index >= g.questionCount)
        throw new BackendError('index_invalid')
      this.paused.delete(gameId)
      const now = this.now()
      g.status = change.status
      g.currentIndex = change.index
      g.round = change.round
      g.phaseStartedAt = new Date(now).toISOString()
      g.phaseEndsAt = change.durationS
        ? new Date(now + change.durationS * 1000).toISOString()
        : null
      const f = change.fields ?? {}
      if ('publicQuestion' in f) g.publicQuestion = f.publicQuestion ?? null
      if ('reveal' in f) g.reveal = f.reveal ?? null
      if ('distribution' in f) g.distribution = f.distribution ?? null
      if ('leaderboard' in f) g.leaderboard = f.leaderboard ?? null
      this.emitGame(g)
      return this.copy(g)
    },

    applyResults: async (gameId, results: AnswerResult[]) => {
      for (const r of results) {
        const a = this.answers.get(r.answerId)
        if (!a || a.gameId !== gameId) throw new BackendError('answer_not_found')
        if (r.correctness < 0 || r.correctness > 1) throw new BackendError('results_invalid')
        a.correctness = r.correctness
        a.points = Math.round(r.points)
        a.feedback = r.feedback
      }
      for (const p of this.players.values()) {
        if (p.gameId !== gameId) continue
        const sum = [...this.answers.values()]
          .filter((a) => a.playerId === p.id)
          .reduce((s, a) => s + (a.points ?? 0), 0)
        p.score = Math.max(0, sum)
      }
      // Teampunkte wie apply_results (Durchschnitt bzw. Summe aktiver Mitglieder)
      const g = this.games.get(gameId)
      const scoring = g ? resolveSettings(g.settings).teamScoring : 'avg'
      for (const t of this.teamsOf(gameId)) {
        const members = [...this.players.values()]
          .filter((p) => p.teamId === t.id && !p.kicked)
          .map((p) => p.score)
        t.score = teamScore(members, scoring)
      }
      this.emit(this.playerListeners, gameId)
    },

    saveTeamHints: async (gameId, index, hints) => {
      const g = this.requireGame(gameId)
      if (index < 0 || index >= g.questionCount) throw new BackendError('index_invalid')
      for (const { teamId, hint } of hints) {
        if (this.teams.get(teamId)?.gameId !== gameId) throw new BackendError('team_invalid')
        this.teamHints.set(`${gameId}:${index}:${teamId}`, structuredClone(hint))
      }
    },

    promoteDrafts: async (gameId, index, round, responseMs) => {
      this.requireGame(gameId)
      if (responseMs !== null && responseMs < 0) throw new BackendError('invalid_response_ms')
      let count = 0
      for (const [key, payload] of this.drafts) {
        const [g, playerId, i, r] = key.split(':')
        if (g !== gameId || Number(i) !== index || Number(r) !== round) continue
        this.drafts.delete(key)
        const p = this.players.get(playerId)
        if (!p || p.kicked || this.findAnswer(playerId, index, round)) continue
        const a = {
          id: newId('answer'),
          gameId,
          playerId,
          questionIndex: index,
          round,
          payload,
          confidence: null,
          responseMs,
          correctness: null,
          points: null,
          feedback: null,
          autoSubmitted: true,
        }
        this.answers.set(a.id, a)
        count++
      }
      if (count > 0) this.emit(this.answerListeners, gameId)
      return count
    },

    subscribeGame: (gameId, cb) => this.listen(this.gameListeners, gameId, cb),
    subscribePlayers: (gameId, cb) => this.listen(this.playerListeners, gameId, cb),
    subscribeAnswers: (gameId, cb) => this.listen(this.answerListeners, gameId, cb),
  }

  /** Entfernt einen Spieler (wie das Setzen von players.kicked durch die Lehrkraft) */
  kick(playerId: string) {
    const p = this.players.get(playerId)
    if (!p) return
    p.kicked = true
    this.emit(this.playerListeners, p.gameId)
  }

  // ---------------------------------------------------------------------------
  // Nur für den Testmodus im Editor (CLAUDE.md 7.5)
  // ---------------------------------------------------------------------------

  /** Restzeit angehaltener Fragen je Spiel (ms) */
  private paused = new Map<string, { remainingMs: number; at: number }>()

  isPaused(gameId: string): boolean {
    return this.paused.has(gameId)
  }

  /** Zeit der laufenden Frage anhalten: kein Ende mehr, bis `resumeTimer` */
  pauseTimer(gameId: string): boolean {
    const g = this.requireGame(gameId)
    if (g.status !== 'question' || !g.phaseEndsAt || this.paused.has(gameId)) return false
    const now = this.now()
    this.paused.set(gameId, { remainingMs: Math.max(0, Date.parse(g.phaseEndsAt) - now), at: now })
    g.phaseEndsAt = null
    this.emitGame(g)
    return true
  }

  /** Zeit fortsetzen; der Phasenbeginn rückt um die Pause nach (Antwortzeiten ohne Pause) */
  resumeTimer(gameId: string): boolean {
    const pause = this.paused.get(gameId)
    if (!pause) return false
    this.paused.delete(gameId)
    const g = this.requireGame(gameId)
    if (g.status !== 'question') return false
    const now = this.now()
    if (g.phaseStartedAt) {
      g.phaseStartedAt = new Date(Date.parse(g.phaseStartedAt) + (now - pause.at)).toISOString()
    }
    g.phaseEndsAt = new Date(now + pause.remainingMs).toISOString()
    this.emitGame(g)
    return true
  }

  /** Antworten zu einer Frage löschen (Springen zu einer schon gespielten Frage) */
  clearAnswers(gameId: string, index: number) {
    for (const [id, a] of this.answers) {
      if (a.gameId === gameId && a.questionIndex === index) this.answers.delete(id)
    }
    for (const key of this.teamHints.keys()) {
      if (key.startsWith(`${gameId}:${index}:`)) this.teamHints.delete(key)
    }
    for (const key of this.drafts.keys()) {
      const [g, , i] = key.split(':')
      if (g === gameId && Number(i) === index) this.drafts.delete(key)
    }
    this.emit(this.answerListeners, gameId)
  }

  // ---------------------------------------------------------------------------
  // SuS (je anonymer Nutzer-ID)
  // ---------------------------------------------------------------------------

  player(userId: string): PlayerBackend {
    const myPlayer = (gameId: string) =>
      [...this.players.values()].find((p) => p.gameId === gameId && p.userId === userId)

    return {
      lookupGame: async (pin): Promise<LobbyInfo | null> => {
        const g = this.findByPin(pin)
        if (!g) return null
        const s = resolveSettings(g.settings)
        return {
          gameId: g.id,
          title: g.quizTitle,
          mode: g.mode,
          status: g.status,
          nicknameMode: this.nicknameMode(g),
          anonymity: s.anonymity,
          joinable: g.status === 'lobby' || s.allowLateJoin,
          alreadyJoined: Boolean(myPlayer(g.id) && !myPlayer(g.id)!.kicked),
          kicked: Boolean(myPlayer(g.id)?.kicked),
          teamAssignment: g.mode === 'team' ? s.teamAssignment : null,
          teams:
            g.mode === 'team'
              ? this.teamsOf(g.id).map(({ id, name, color, icon }) => ({ id, name, color, icon }))
              : [],
          codes: this.nicknameMode(g) === 'roster' ? this.codesOf(g.id) : [],
        }
      },

      joinGame: async (pin, nickname, options = {}): Promise<JoinResult> => {
        const g = this.findByPin(pin)
        if (!g) throw new BackendError('game_not_found')
        const existing = myPlayer(g.id)
        if (existing?.kicked) {
          // vor Spielbeginn entfernt: mit neuem Namen neu beitreten (wie join_game)
          if (g.status !== 'lobby') throw new BackendError('kicked')
          this.players.delete(existing.id)
        } else if (existing) {
          return { ...this.joinOut(existing), rejoined: true }
        }
        const s = resolveSettings(g.settings)
        if (g.status !== 'lobby' && !s.allowLateJoin) throw new BackendError('game_started')
        const taken = (name: string) =>
          [...this.players.values()].some(
            (p) => p.gameId === g.id && p.nickname.toLowerCase() === name.toLowerCase(),
          )
        let name: string
        let avatar: string | null = null
        let teamId: string | null = null
        const mode = this.nicknameMode(g)
        if (mode === 'roster') {
          name = cleanText(options.code ?? '')
          const roster = this.rosters.get(g.id)
          if (!roster?.has(name)) throw new BackendError('code_invalid')
          if ([...this.players.values()].some((p) => p.gameId === g.id && p.nickname === name)) {
            throw new BackendError('code_taken')
          }
          teamId = roster.get(name) ?? null
        } else if (mode === 'generated') {
          const gen = generateNickname(taken, this.random)
          name = gen.nickname
          avatar = gen.avatar
        } else {
          name = (nickname ?? '').trim().replace(/\s+/g, ' ')
          if (name.length < 2 || name.length > 20) throw new BackendError('nickname_invalid')
          if (taken(name)) throw new BackendError('nickname_taken')
        }
        if (g.mode === 'team') {
          if (s.teamAssignment === 'choose') {
            if (!options.teamId || this.teams.get(options.teamId)?.gameId !== g.id) {
              throw new BackendError('team_invalid')
            }
            teamId = options.teamId
          } else if (s.teamAssignment === 'random') {
            teamId = this.smallestTeam(g.id)
          } else if (s.teamAssignment === 'manual') {
            // „in der Lobby“: Nachzügler nach dem Start kommen ins kleinste Team
            teamId = g.status === 'lobby' ? null : this.smallestTeam(g.id)
          }
        }
        const p = {
          id: newId('player'),
          gameId: g.id,
          userId,
          nickname: name,
          avatar,
          teamId,
          score: 0,
          kicked: false,
          joinedAt: this.iso(),
        }
        this.players.set(p.id, p)
        this.emit(this.playerListeners, g.id)
        return { ...this.joinOut(p), rejoined: false }
      },

      getGame: async (gameId) => {
        const p = myPlayer(gameId)
        if (!p) throw new BackendError('not_in_game')
        if (p.kicked) throw new BackendError('kicked')
        return this.copy(this.requireGame(gameId))
      },

      listTeams: async (gameId) => {
        const p = myPlayer(gameId)
        if (!p || p.kicked) throw new BackendError('not_in_game')
        return this.teamsOf(gameId).map((t) => ({ ...t }))
      },

      getMyPlayer: async (gameId) => {
        const p = myPlayer(gameId)
        return p ? this.playerOut(p) : null
      },

      getMyAnswers: async (gameId) => {
        const p = myPlayer(gameId)
        if (!p) return []
        return [...this.answers.values()]
          .filter((a) => a.playerId === p.id)
          .map((a) => this.answerOut(a))
      },

      submitAnswer: async (gameId, index, round, payload, confidence = null) => {
        const { p, g, now } = this.checkAnswerable(myPlayer(gameId), gameId, index, round, payload)
        if (confidence != null && (confidence < 1 || confidence > 3))
          throw new BackendError('confidence_invalid')
        if (this.findAnswer(p.id, index, round)) throw new BackendError('already_answered')
        const responseMs = Math.max(
          0,
          now - Date.parse(g.phaseStartedAt ?? new Date(now).toISOString()),
        )
        const a = {
          id: newId('answer'),
          gameId,
          playerId: p.id,
          questionIndex: index,
          round,
          payload: structuredClone(payload),
          confidence: confidence ?? null,
          responseMs,
          correctness: null,
          points: null,
          feedback: null,
          autoSubmitted: false,
        }
        this.answers.set(a.id, a)
        this.drafts.delete(`${gameId}:${p.id}:${index}:${round}`)
        this.emit(this.answerListeners, gameId)
        return { answerId: a.id, responseMs }
      },

      setConfidence: async (gameId, index, round, confidence) => {
        const p = myPlayer(gameId)
        if (!p) throw new BackendError('not_in_game')
        if (p.kicked) throw new BackendError('kicked')
        const g = this.requireGame(gameId)
        if (g.currentIndex !== index || (g.status !== 'question' && g.status !== 'closed'))
          throw new BackendError('question_closed')
        if (!Number.isInteger(confidence) || confidence < 1 || confidence > 3)
          throw new BackendError('confidence_invalid')
        const a = [...this.answers.values()].find(
          (x) => x.playerId === p.id && x.questionIndex === index && x.round === round,
        )
        if (!a) throw new BackendError('answer_not_found')
        a.confidence = confidence
        this.emit(this.answerListeners, gameId)
      },

      getMyTeamHint: async (gameId, index) => {
        const p = myPlayer(gameId)
        if (!p) throw new BackendError('not_in_game')
        if (p.kicked) throw new BackendError('kicked')
        if (!p.teamId) return null
        const hint = this.teamHints.get(`${gameId}:${index}:${p.teamId}`)
        return hint ? structuredClone(hint) : null
      },

      saveDraft: async (gameId, index, round, payload) => {
        const { p } = this.checkAnswerable(myPlayer(gameId), gameId, index, round, payload)
        if (this.findAnswer(p.id, index, round)) return
        this.drafts.set(`${gameId}:${p.id}:${index}:${round}`, structuredClone(payload))
      },

      getMyDraft: async (gameId, index, round) => {
        const p = myPlayer(gameId)
        if (!p || p.kicked) return null
        const draft = this.drafts.get(`${gameId}:${p.id}:${index}:${round}`)
        return draft === undefined ? null : structuredClone(draft)
      },

      subscribeGame: (gameId, cb) => this.listen(this.gameListeners, gameId, cb),
    }
  }

  // ---------------------------------------------------------------------------

  /** Prüft das Team-Setup wie create_game in der Datenbank */
  private checkSetup(settings: PartialSettings, setup: GameSetup) {
    if (setup.mode !== 'single' && setup.mode !== 'team') throw new BackendError('mode_invalid')
    if (
      settings.anonymity === 'full' &&
      (settings.nicknameMode === 'roster' || settings.teamAssignment === 'roster')
    ) {
      throw new BackendError('roster_not_allowed')
    }
    const teamList = setup.mode === 'team' && settings.teamAssignment === 'roster'
    const courseList = usesCourseList(setup.mode, settings)
    const usesRoster = teamList || courseList
    const teams: Pick<TeamRow, 'name' | 'color' | 'icon'>[] = []
    const roster: [string, number | null][] = []
    const addCode = (raw: string, team: number | null) => {
      const code = cleanText(raw)
      if (code.length < 1 || code.length > CODE_MAX) throw new BackendError('roster_invalid')
      if (roster.some(([c]) => c === code)) throw new BackendError('roster_invalid')
      roster.push([code, team])
    }
    if (setup.mode === 'team') {
      if (setup.teams.length < MIN_TEAMS || setup.teams.length > MAX_TEAMS_PER_GAME) {
        throw new BackendError('teams_invalid')
      }
      setup.teams.forEach((t, i) => {
        const name = cleanText(t.name)
        if (name.length < 1 || name.length > TEAM_NAME_MAX) throw new BackendError('teams_invalid')
        teams.push({ name, color: t.color ?? null, icon: t.icon ?? null })
        if (teamList) for (const m of t.members ?? []) addCode(m, i)
      })
    }
    if (courseList) {
      for (const c of setup.codes ?? []) addCode(c, null)
    }
    if (usesRoster && roster.length === 0) throw new BackendError('roster_empty')
    return { teams, roster: usesRoster ? roster : null }
  }

  /** wie private.nickname_mode in der Datenbank */
  private nicknameMode(g: GameRow) {
    const s = resolveSettings(g.settings)
    return g.mode === 'team' && s.teamAssignment === 'roster' ? 'roster' : s.nicknameMode
  }

  private codesOf(gameId: string) {
    const taken = new Set(
      [...this.players.values()].filter((p) => p.gameId === gameId).map((p) => p.nickname),
    )
    return [...(this.rosters.get(gameId)?.keys() ?? [])]
      .sort()
      .map((code) => ({ code, taken: taken.has(code) }))
  }

  /** Team mit den wenigsten aktiven Spielern (bei Gleichstand das erste) */
  private smallestTeam(gameId: string): string | null {
    const counts = this.teamsOf(gameId).map((t) => ({
      id: t.id,
      n: [...this.players.values()].filter((p) => p.teamId === t.id && !p.kicked).length,
    }))
    counts.sort((a, b) => a.n - b.n)
    return counts[0]?.id ?? null
  }

  private teamsOf(gameId: string): TeamRow[] {
    return [...this.teams.values()]
      .filter((t) => t.gameId === gameId)
      .sort((a, b) => a.sort - b.sort)
  }

  private iso() {
    return new Date(this.now()).toISOString()
  }

  private findByPin(pin: string) {
    return [...this.games.values()].find((g) => g.pin === pin && g.status !== 'finished')
  }

  private requireGame(id: string): GameRow {
    const g = this.games.get(id)
    if (!g) throw new BackendError('game_not_found')
    return g
  }

  private copy(g: GameRow): GameRow {
    return structuredClone(g)
  }

  private playerOut(p: PlayerRow & { userId: string }): PlayerRow {
    const { userId: _ignored, ...rest } = p
    return { ...rest }
  }

  private findAnswer(playerId: string, index: number, round: number) {
    return [...this.answers.values()].find(
      (a) => a.playerId === playerId && a.questionIndex === index && a.round === round,
    )
  }

  /** Prüfungen von submit_answer bzw. save_draft (Zeitfenster, Runde, nicht entfernt) */
  private checkAnswerable(
    p: (PlayerRow & { userId: string }) | undefined,
    gameId: string,
    index: number,
    round: number,
    payload: unknown,
  ) {
    if (!p) throw new BackendError('not_in_game')
    if (p.kicked) throw new BackendError('kicked')
    const g = this.requireGame(gameId)
    if (g.status !== 'question') throw new BackendError('question_closed')
    if (g.currentIndex !== index || g.round !== round) throw new BackendError('wrong_question')
    if (g.publicQuestion?.type === 'slide') throw new BackendError('no_answer_expected')
    const now = this.now()
    if (g.phaseEndsAt && now > Date.parse(g.phaseEndsAt) + 1000) throw new BackendError('time_up')
    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
      throw new BackendError('payload_invalid')
    }
    // Beitritt während Runde 2: erst ab der nächsten Frage dabei (CLAUDE.md 6.6)
    if (round === 2 && g.phaseStartedAt && Date.parse(p.joinedAt) > Date.parse(g.phaseStartedAt))
      throw new BackendError('joined_late')
    return { p, g, now }
  }

  private answerOut(a: AnswerRow & { gameId: string }): AnswerRow {
    const { gameId: _ignored, ...rest } = a
    return structuredClone(rest)
  }

  private joinOut(p: PlayerRow): Omit<JoinResult, 'rejoined'> {
    return {
      playerId: p.id,
      gameId: p.gameId,
      nickname: p.nickname,
      avatar: p.avatar,
      teamId: p.teamId,
    }
  }

  private listen<T>(map: Map<string, Set<T>>, id: string, cb: T): Unsubscribe {
    if (!map.has(id)) map.set(id, new Set())
    map.get(id)!.add(cb)
    return () => map.get(id)?.delete(cb)
  }

  private emitGame(g: GameRow) {
    const snapshot = this.copy(g)
    this.gameListeners.get(g.id)?.forEach((cb) => queueMicrotask(() => cb(snapshot)))
  }

  private emit(map: Map<string, Set<() => void>>, id: string) {
    map.get(id)?.forEach((cb) => queueMicrotask(cb))
  }
}

export type { PartialSettings }
