import { useEffect, useState, type ReactNode } from 'react'
import { resolveSettings, type GameSettings, type PartialSettings } from '../../core/settings'
import {
  buildGameSetup,
  presetCodes,
  resizeTeams,
  settingsForMode,
  validateTeams,
  type GameSetup,
  type TeamPreset,
  type TeamSpec,
} from '../../core/teams'
import { listTeamPresets } from '../../lib/teamPresets'
import { Button } from '../../ui'
import { SettingsForm } from './SettingsForm'
import styles from './Setup.module.css'
import { TeamSetup, type GameMode } from './TeamSetup'

type Props = {
  /** Standard-Einstellungen des Quiz */
  initialSettings: PartialSettings
  busy: boolean
  submitLabel: string
  onSubmit(settings: GameSettings, setup: GameSetup): void
  /** zusätzliche Felder vor dem Knopf (z. B. simulierte Mitspieler) */
  children?: ReactNode
}

/** Modus, Teams und Einstellungen eines Spiels – für „Spiel einrichten“ und den Testmodus */
export function GameSetupForm({ initialSettings, busy, submitLabel, onSubmit, children }: Props) {
  const [settings, setSettings] = useState<GameSettings>(() => resolveSettings(initialSettings))
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<GameMode>('single')
  const [teams, setTeams] = useState<TeamSpec[]>(() => resizeTeams([], 4))
  const [presets, setPresets] = useState<TeamPreset[] | null>(null)
  const [presetId, setPresetId] = useState<string | null>(null)
  const [problems, setProblems] = useState<string[]>([])

  // Team-Listen erst laden, wenn sie gebraucht werden
  const resolved = resolveSettings(settingsForMode(settings, mode))
  const needsPresets =
    (mode === 'team' && resolved.teamAssignment === 'roster') ||
    (mode === 'single' && resolved.nicknameMode === 'roster')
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

  function submit() {
    const effective = resolveSettings(settingsForMode(settings, mode))
    const setup = prepare(effective)
    if (setup) onSubmit(effective, setup)
  }

  return (
    <>
      {error && (
        <div role="alert" className={styles.error}>
          {error}
        </div>
      )}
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
      <SettingsForm value={settings} onChange={setSettings} disabled={busy} mode={mode} />
      {children}
      {problems.length > 0 && (
        <ul role="alert" className={styles.error}>
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      <div className={styles.actions}>
        <Button size="lg" disabled={busy} onClick={submit}>
          {submitLabel}
        </Button>
      </div>
    </>
  )
}
