/**
 * Supabase-Umsetzung der Transportschicht (CLAUDE.md 3.2a).
 * Spiellogik liegt in core/, hier wird nur gelesen, geschrieben und abonniert.
 */
import type { PostgrestError, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js'
import {
  BackendError,
  cleanNickname,
  type AnswerRow,
  type GameRow,
  type HostBackend,
  type JoinResult,
  type LobbyInfo,
  type PlayerBackend,
  type PlayerRow,
  type TeamRow,
  type Unsubscribe,
} from '../core/backend'
import type { TeamHint } from '../core/types'
import { ensureAnonymousSession } from './auth'
import { requireSupabase } from './supabase'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>

export function mapGame(r: Row): GameRow {
  return {
    id: r.id,
    pin: r.pin,
    quizId: r.quiz_id,
    quizTitle: r.quiz_title,
    mode: r.mode,
    settings: r.settings ?? {},
    status: r.status,
    currentIndex: r.current_index,
    round: r.round,
    questionCount: r.question_count,
    publicQuestion: r.public_question ?? null,
    reveal: r.reveal ?? null,
    distribution: r.distribution ?? null,
    leaderboard: r.leaderboard ?? null,
    phaseStartedAt: r.phase_started_at,
    phaseEndsAt: r.phase_ends_at,
    createdAt: r.created_at,
  }
}

export function mapTeam(r: Row): TeamRow {
  return {
    id: r.id,
    gameId: r.game_id,
    name: r.name ?? '',
    color: r.color ?? null,
    icon: r.icon ?? null,
    sort: r.sort ?? 0,
    score: Number(r.score ?? 0),
  }
}

export function mapPlayer(r: Row): PlayerRow {
  return {
    id: r.id,
    gameId: r.game_id,
    nickname: r.nickname,
    avatar: r.avatar ?? null,
    teamId: r.team_id ?? null,
    score: Number(r.score ?? 0),
    kicked: Boolean(r.kicked),
    joinedAt: r.joined_at,
  }
}

export function mapAnswer(r: Row): AnswerRow {
  return {
    id: r.id,
    playerId: r.player_id,
    questionIndex: r.question_index,
    round: r.round,
    payload: r.payload,
    confidence: r.confidence ?? null,
    responseMs: r.response_ms ?? null,
    correctness: r.correctness == null ? null : Number(r.correctness),
    points: r.points == null ? null : Number(r.points),
    feedback: r.feedback ?? null,
    autoSubmitted: r.auto_submitted === true,
  }
}

/** Fehler aus RPCs (z. B. „nickname_taken“) in BackendError übersetzen */
function toError(error: PostgrestError | Error): BackendError {
  const message = error.message ?? ''
  const code = 'code' in error ? error.code : undefined
  if (code === '23505') return new BackendError('nickname_taken')
  if (code === '23514') return new BackendError('nickname_invalid')
  if (/^[a-z_]+$/.test(message)) return new BackendError(message)
  if (/fetch|network|Failed to/i.test(message)) return new BackendError('network')
  return new BackendError('unknown', `Fehler: ${message}`)
}

function check<T>(result: { data: T; error: PostgrestError | null }): T {
  if (result.error) throw toError(result.error)
  return result.data
}

/**
 * Abonniert Änderungen per Realtime. Nach jedem (Wieder-)Verbinden wird `onConnected`
 * aufgerufen, damit der Zustand neu eingelesen wird (CLAUDE.md 3.2).
 */
function subscribe(
  client: SupabaseClient,
  name: string,
  table: string,
  filter: string,
  event: 'INSERT' | 'UPDATE' | '*',
  onRow: (row: Row) => void,
  onConnected?: () => void,
): Unsubscribe {
  const channel: RealtimeChannel = client
    .channel(`${name}:${filter}:${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes' as never, { event, schema: 'public', table, filter }, (payload: Row) =>
      onRow((payload.new ?? {}) as Row),
    )
    .subscribe((status, err) => {
      if (status === 'SUBSCRIBED') {
        console.info(`[Quizel] Realtime ${name}: verbunden`)
        onConnected?.()
      } else console.warn(`[Quizel] Realtime ${name}: ${status}`, err?.message ?? '')
    })
  return () => {
    void client.removeChannel(channel)
  }
}

export function createHostBackend(): HostBackend {
  const client = requireSupabase()

  const getGame = async (gameId: string) =>
    mapGame(check(await client.from('games').select('*').eq('id', gameId).single()) as Row)

  return {
    async createGame(quizId, settings, setup = { mode: 'single' }) {
      const teamSetup =
        setup.mode === 'team' ? { teams: setup.teams } : setup.codes ? { codes: setup.codes } : null
      const data = check(
        await client.rpc('create_game', {
          p_quiz_id: quizId,
          p_mode: setup.mode,
          p_settings: settings,
          p_team_setup: teamSetup,
        }),
      ) as Row
      return { gameId: data.game_id, pin: data.pin }
    },

    getGame,

    async listTeams(gameId) {
      const rows = check(
        await client.from('teams').select('*').eq('game_id', gameId).order('sort'),
      ) as Row[]
      return rows.map(mapTeam)
    },

    async updateSettings(gameId, settings) {
      check(await client.from('games').update({ settings }).eq('id', gameId))
    },

    async kickPlayer(gameId, playerId) {
      check(
        await client
          .from('players')
          .update({ kicked: true })
          .eq('id', playerId)
          .eq('game_id', gameId),
      )
    },

    async renamePlayer(gameId, playerId, nickname) {
      const name = cleanNickname(nickname)
      if (!name) throw new BackendError('nickname_invalid')
      check(
        await client
          .from('players')
          .update({ nickname: name })
          .eq('id', playerId)
          .eq('game_id', gameId),
      )
    },

    async listRosterCodes(gameId) {
      const data = check(
        await client.from('roster').select('code').eq('game_id', gameId).order('code'),
      ) as { code: string }[] | null
      return (data ?? []).map((r) => r.code).sort((a, b) => a.localeCompare(b, 'de'))
    },

    async assignRosterName(gameId, playerId, code) {
      const data = check(
        await client.rpc('assign_roster_name', {
          p_game_id: gameId,
          p_player_id: playerId,
          p_code: code,
        }),
      ) as { swapped_with?: string | null } | null
      return { swappedWith: data?.swapped_with ?? null }
    },

    async setPlayerTeam(gameId, playerId, teamId) {
      check(
        await client
          .from('players')
          .update({ team_id: teamId })
          .eq('id', playerId)
          .eq('game_id', gameId),
      )
    },

    async shuffleTeams(gameId, onlyUnassigned = false) {
      check(
        await client.rpc('shuffle_teams', {
          p_game_id: gameId,
          p_only_unassigned: onlyUnassigned,
        }),
      )
    },

    async listPlayers(gameId) {
      const rows = check(
        await client.from('players').select('*').eq('game_id', gameId).order('joined_at'),
      ) as Row[]
      return rows.map(mapPlayer)
    },

    async listAnswers(gameId, index, round) {
      const rows = check(
        await client
          .from('answers')
          .select('*')
          .eq('game_id', gameId)
          .eq('question_index', index)
          .eq('round', round),
      ) as Row[]
      return rows.map(mapAnswer)
    },

    async startPhase(gameId, change) {
      const f = change.fields ?? {}
      const fields: Row = {}
      if ('publicQuestion' in f) fields.public_question = f.publicQuestion ?? null
      if ('reveal' in f) fields.reveal = f.reveal ?? null
      if ('distribution' in f) fields.distribution = f.distribution ?? null
      if ('leaderboard' in f) fields.leaderboard = f.leaderboard ?? null
      check(
        await client.rpc('start_phase', {
          p_game_id: gameId,
          p_status: change.status,
          p_index: change.index,
          p_round: change.round,
          p_duration_s: change.durationS,
          p_fields: fields,
        }),
      )
      return getGame(gameId)
    },

    async applyResults(gameId, results) {
      check(
        await client.rpc('apply_results', {
          p_game_id: gameId,
          p_results: results.map((r) => ({
            answer_id: r.answerId,
            correctness: r.correctness,
            points: r.points,
            feedback: r.feedback,
          })),
        }),
      )
    },

    async saveTeamHints(gameId, index, hints) {
      if (hints.length === 0) return
      check(
        await client.from('team_round_hints').upsert(
          hints.map(({ teamId, hint }) => ({
            game_id: gameId,
            question_index: index,
            team_id: teamId,
            hint,
          })),
          { onConflict: 'game_id,question_index,team_id' },
        ),
      )
    },

    async promoteDrafts(gameId, index, round, responseMs) {
      const data = check(
        await client.rpc('promote_drafts', {
          p_game_id: gameId,
          p_question_index: index,
          p_round: round,
          p_response_ms: responseMs === null ? null : Math.round(responseMs),
        }),
      )
      return Number(data ?? 0)
    },

    subscribeGame(gameId, onChange) {
      return subscribe(
        client,
        'host-game',
        'games',
        `id=eq.${gameId}`,
        'UPDATE',
        (row) => onChange(mapGame(row)),
        () => void getGame(gameId).then(onChange, () => undefined),
      )
    },

    subscribePlayers(gameId, onChange) {
      return subscribe(
        client,
        'host-players',
        'players',
        `game_id=eq.${gameId}`,
        '*',
        onChange,
        onChange,
      )
    },

    subscribeAnswers(gameId, onChange) {
      return subscribe(
        client,
        'host-answers',
        'answers',
        `game_id=eq.${gameId}`,
        '*',
        onChange,
        onChange,
      )
    },
  }
}

/** SuS-Zugang; `client` nur für den Lasttest (eigene Sitzung je simuliertem Gerät) */
export function createPlayerBackend(client: SupabaseClient = requireSupabase()): PlayerBackend {
  const getMyPlayer = async (gameId: string) => {
    const { data: session } = await client.auth.getSession()
    const uid = session.session?.user.id
    if (!uid) return null
    const row = check(
      await client
        .from('players')
        .select('*')
        .eq('game_id', gameId)
        .eq('user_id', uid)
        .maybeSingle(),
    )
    return row ? mapPlayer(row) : null
  }

  const getGame = async (gameId: string) => {
    const result = await client.from('games').select('*').eq('id', gameId).maybeSingle()
    const row = check(result)
    // RLS: nicht (mehr) im Spiel bzw. entfernt → keine Zeile
    if (!row) {
      const me = await getMyPlayer(gameId).catch(() => null)
      throw new BackendError(me?.kicked ? 'kicked' : 'not_in_game')
    }
    return mapGame(row)
  }

  return {
    async lookupGame(pin): Promise<LobbyInfo | null> {
      const data = check(await client.rpc('lookup_game', { p_pin: pin })) as Row | null
      if (!data) return null
      return {
        gameId: data.game_id,
        title: data.title,
        mode: data.mode,
        status: data.status,
        nicknameMode: data.nickname_mode,
        anonymity: data.anonymity,
        joinable: data.joinable,
        alreadyJoined: data.already_joined,
        kicked: Boolean(data.kicked),
        teamAssignment: data.team_assignment ?? null,
        teams: ((data.teams ?? []) as Row[]).map((t) => ({
          id: t.id,
          name: t.name ?? '',
          color: t.color ?? null,
          icon: t.icon ?? null,
        })),
        codes: ((data.codes ?? []) as Row[]).map((c) => ({
          code: String(c.code),
          taken: Boolean(c.taken),
        })),
      }
    },

    async joinGame(pin, nickname, options = {}): Promise<JoinResult> {
      await ensureAnonymousSession(client)
      const data = check(
        await client.rpc('join_game', {
          p_pin: pin,
          p_nickname: nickname,
          p_code: options.code ?? null,
          p_team_id: options.teamId ?? null,
        }),
      ) as Row
      return {
        playerId: data.player_id,
        gameId: data.game_id,
        nickname: data.nickname,
        avatar: data.avatar ?? null,
        teamId: data.team_id ?? null,
        rejoined: Boolean(data.rejoined),
      }
    },

    getGame,

    async listTeams(gameId) {
      const rows = check(
        await client.from('teams').select('*').eq('game_id', gameId).order('sort'),
      ) as Row[]
      return rows.map(mapTeam)
    },

    getMyPlayer,

    async getMyAnswers(gameId) {
      // Nicht nur auf RLS verlassen: Ist die Lehrkraft im selben Browser angemeldet, darf sie
      // alle Antworten ihres Spiels lesen – dann nur die des eigenen Spielers nehmen.
      const me = await getMyPlayer(gameId)
      if (!me) return []
      const rows = check(
        await client
          .from('answers')
          .select('*')
          .eq('game_id', gameId)
          .eq('player_id', me.id)
          .order('question_index'),
      ) as Row[]
      return rows.map(mapAnswer)
    },

    async submitAnswer(gameId, index, round, payload, confidence = null) {
      const data = check(
        await client.rpc('submit_answer', {
          p_game_id: gameId,
          p_question_index: index,
          p_round: round,
          p_payload: payload,
          p_confidence: confidence,
        }),
      ) as Row
      return { answerId: data.answer_id, responseMs: data.response_ms }
    },

    async setConfidence(gameId, index, round, confidence) {
      check(
        await client.rpc('set_confidence', {
          p_game_id: gameId,
          p_question_index: index,
          p_round: round,
          p_confidence: confidence,
        }),
      )
    },

    async getMyTeamHint(gameId, index) {
      // RLS: nur die Zeile des eigenen Teams ist lesbar – die Lehrkraft (selber Browser) sieht
      // alle Teams, daher ausdrücklich nach dem eigenen Team filtern
      const me = await getMyPlayer(gameId)
      if (!me?.teamId) return null
      const rows = check(
        await client
          .from('team_round_hints')
          .select('hint')
          .eq('game_id', gameId)
          .eq('question_index', index)
          .eq('team_id', me.teamId)
          .limit(1),
      ) as Row[]
      return (rows[0]?.hint as TeamHint | undefined) ?? null
    },

    async saveDraft(gameId, index, round, payload) {
      check(
        await client.rpc('save_draft', {
          p_game_id: gameId,
          p_question_index: index,
          p_round: round,
          p_payload: payload,
        }),
      )
    },

    async getMyDraft(gameId, index, round) {
      // RLS: nur der eigene Entwurf ist lesbar – außer für die Lehrkraft (selber Browser)
      const me = await getMyPlayer(gameId)
      if (!me) return null
      const rows = check(
        await client
          .from('answer_drafts')
          .select('payload')
          .eq('game_id', gameId)
          .eq('player_id', me.id)
          .eq('question_index', index)
          .eq('round', round)
          .limit(1),
      ) as Row[]
      return rows[0]?.payload ?? null
    },

    subscribeGame(gameId, onChange) {
      return subscribe(
        client,
        'player-game',
        'games',
        `id=eq.${gameId}`,
        'UPDATE',
        (row) => onChange(mapGame(row)),
        () => void getGame(gameId).then(onChange, () => undefined),
      )
    },
  }
}
