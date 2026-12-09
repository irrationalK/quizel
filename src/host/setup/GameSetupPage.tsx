import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { resolveSettings, type GameSettings } from '../../core/settings'
import {
  buildGameSetup,
  presetCodes,
  resizeTeams,
  settingsForMode,
  validateTeams,
  type TeamPreset,
  type TeamSpec,
} from '../../core/teams'
import { createHostBackend } from '../../lib/gameBackend'
import { getQuiz, type StoredQuiz } from '../../lib/quizzes'
import { listTeamPresets } from '../../lib/teamPresets'
import { Button, Card } from '../../ui'
import { SettingsForm } from './SettingsForm'
import styles from './Setup.module.css'
import { TeamSetup, type GameMode } from './TeamSetup'

/** Spiel einrichten (#/host/quiz/:id/start): Modus, Teams und Einstellungen. */
export function GameSetupPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const backend = useMemo(() => createHostBackend(), [])
  const [quiz, setQuiz] = useState<StoredQuiz | null>(null)
  const [settings, setSettings] = useState<GameSettings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<GameMode>('single')
  const [teams, setTeams] = useState<TeamSpec[]>(() => resizeTeams([], 4))
  const [presets, setPresets] = useState<TeamPreset[] | null>(null)
  const [presetId, setPresetId] = useState<string | null>(null)
  const [problems, setProblems] = useState<string[]>([])

  useEffect(() => {
    let active = true
    getQuiz(id).then(
      (q) => {
        if (!active) return
        setQuiz(q)
        setSettings(resolveSettings(q.settings))
      },
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      active = false
    }
  }, [id])

  // Team-Listen erst laden, wenn sie gebraucht werden
  const resolved = settings ? resolveSettings(settingsForMode(settings, mode)) : null
  const needsPresets =
    resolved !== null &&
    ((mode === 'team' && resolved.teamAssignment === 'roster') ||
      (mode === 'single' && resolved.nicknameMode === 'roster'))
  useEffect(() => {
    if (!needsPresets || presets !== null) return
    let active = true
    listTeamPresets().then(
      (list) => {
        if (!active) return
        setPresets(list)
        if (list.length === 1) setPresetId(list[0].id)
      },
      (e: unknown) => {
        if (!active) return
        setPresets([])
        setError(e instanceof Error ? e.message : String(e))
      },
    )
    return () => {
      active = false
    }
  }, [needsPresets, presets])

  /** Prüft die Eingaben; gibt das Setup für create_game zurück oder null */
  function prepare(effective: GameSettings) {
    const preset = presets?.find((p) => p.id === presetId) ?? null
    const issues: string[] = []
    let used: TeamSpec[] = teams
    if (needsPresets) {
      if (!preset) issues.push('Bitte wähle eine Team-Liste.')
      else {
        used = preset.teams
        if (mode === 'team') issues.push(...validateTeams(used, true))
        else if (presetCodes(used).length === 0) issues.push('Die Team-Liste enthält keine Kürzel.')
      }
    } else if (mode === 'team') {
      issues.push(...validateTeams(used, false))
    }
    setProblems(issues)
    return issues.length > 0 ? null : buildGameSetup(mode, effective, used)
  }

  async function start() {
    if (!quiz || !settings) return
    const effective = resolveSettings(settingsForMode(settings, mode))
    const setup = prepare(effective)
    if (!setup) return
    setBusy(true)
    setError(null)
    try {
      const { gameId } = await backend.createGame(quiz.id, effective, setup)
      navigate(`/host/game/${gameId}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das Spiel konnte nicht erstellt werden.')
      setBusy(false)
    }
  }

  return (
    <div className={page.narrow} style={{ maxWidth: 760 }}>
      <Link to="/host">← Bibliothek</Link>
      {error && (
        <div role="alert" className={styles.error}>
          {error}
        </div>
      )}
      {!quiz && !error && <p className={page.muted}>Lade Quiz …</p>}
      {quiz && settings && (
        <Card pop className={page.stack}>
          <div className={styles.header}>
            <h1>Spiel einrichten</h1>
            <p className={page.muted}>
              {quiz.title} · {quiz.questions.length}{' '}
              {quiz.questions.length === 1 ? 'Frage' : 'Fragen'}
            </p>
          </div>
          {resolved && (
            <TeamSetup
              mode={mode}
              onMode={setMode}
              settings={resolved}
              onSettings={(patch) => setSettings({ ...settings, ...patch })}
              teams={teams}
              onTeams={setTeams}
              presets={presets}
              presetId={presetId}
              onPreset={setPresetId}
              disabled={busy}
            />
          )}
          <SettingsForm value={settings} onChange={setSettings} disabled={busy} mode={mode} />
          {problems.length > 0 && (
            <ul role="alert" className={styles.error}>
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <div className={styles.actions}>
            <Button size="lg" disabled={busy} onClick={() => void start()}>
              {busy ? 'Spiel wird erstellt …' : 'Spiel erstellen'}
            </Button>
          </div>
          <p className={page.muted}>
            Danach erscheinen QR-Code und PIN. Das Spiel beginnt erst, wenn du „Start“ drückst.
          </p>
        </Card>
      )}
    </div>
  )
}
