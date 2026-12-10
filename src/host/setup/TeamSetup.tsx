import { Link } from 'react-router-dom'
import type { GameSettings } from '../../core/settings'
import { presetCodes, type TeamPreset, type TeamSpec } from '../../core/teams'
import { Animal, Input, Segmented, Toggle } from '../../ui'
import { TeamListEditor } from '../teams/TeamListEditor'
import styles from './Setup.module.css'

export type GameMode = 'single' | 'team'

type Props = {
  mode: GameMode
  onMode(mode: GameMode): void
  /** aufgelöste Einstellungen (für Anzeige) */
  settings: GameSettings
  onSettings(patch: Partial<GameSettings>): void
  teams: TeamSpec[]
  onTeams(teams: TeamSpec[]): void
  presets: TeamPreset[] | null
  presetId: string | null
  onPreset(id: string | null): void
  disabled?: boolean
}

const ASSIGNMENT_HINT: Record<GameSettings['teamAssignment'], string> = {
  choose: 'Die SuS wählen beim Beitreten selbst ein Team.',
  random: 'Jede Person kommt automatisch ins gerade kleinste Team.',
  roster: 'Die SuS wählen ihr Kürzel aus einer Team-Liste und landen im richtigen Team.',
  manual: 'Die SuS treten ohne Team bei, du verteilst sie in der Lobby.',
}

/** Spielmodus, Teams und Team-Listen beim Einrichten eines Spiels (CLAUDE.md 6.4). */
export function TeamSetup({
  mode,
  onMode,
  settings: s,
  onSettings,
  teams,
  onTeams,
  presets,
  presetId,
  onPreset,
  disabled = false,
}: Props) {
  const fullyAnonymous = s.anonymity === 'full'
  const needsPreset =
    (mode === 'team' && s.teamAssignment === 'roster') ||
    (mode === 'single' && s.nicknameMode === 'roster')

  return (
    <div className={styles.group}>
      <Segmented
        label="Spielmodus"
        value={mode}
        disabled={disabled}
        options={[
          { value: 'single', label: 'Einzeln' },
          { value: 'team', label: 'Teams' },
        ]}
        onChange={onMode}
      />

      {mode === 'team' && (
        <Segmented
          label="Team-Zuteilung"
          hint={
            fullyAnonymous
              ? `${ASSIGNMENT_HINT[s.teamAssignment]} Team-Listen gibt es nicht bei vollständiger Anonymität.`
              : ASSIGNMENT_HINT[s.teamAssignment]
          }
          value={s.teamAssignment}
          disabled={disabled}
          options={[
            { value: 'choose', label: 'SuS wählen' },
            { value: 'random', label: 'zufällig' },
            { value: 'roster', label: 'nach Team-Liste', disabled: fullyAnonymous },
            { value: 'manual', label: 'von Hand' },
          ]}
          onChange={(teamAssignment) => onSettings({ teamAssignment })}
        />
      )}

      {needsPreset && (
        <PresetPicker
          presets={presets}
          presetId={presetId}
          onPreset={onPreset}
          showTeams={mode === 'team'}
          disabled={disabled}
        />
      )}

      {mode === 'team' && !needsPreset && (
        <TeamListEditor teams={teams} onChange={onTeams} disabled={disabled} />
      )}

      {mode === 'team' && (
        <Segmented
          label="Teampunkte"
          hint={
            s.teamScoring === 'avg'
              ? 'Durchschnitt der Mitglieder – fair bei ungleich großen Teams.'
              : 'Summe der Mitglieder – größere Teams sammeln mehr.'
          }
          value={s.teamScoring}
          disabled={disabled || !s.scoring}
          options={[
            { value: 'avg', label: 'Durchschnitt' },
            { value: 'sum', label: 'Summe' },
          ]}
          onChange={(teamScoring) => onSettings({ teamScoring })}
        />
      )}

      {mode === 'team' && (
        <>
          <Toggle
            label="Teamrunde"
            hint={
              s.teamRound
                ? 'Jede Frage erst allein (für die eigene Übersicht), dann im Team neu (für die Teampunkte).'
                : 'Aus: Jede Frage wird nur einmal beantwortet.'
            }
            checked={s.teamRound}
            disabled={disabled}
            onChange={(teamRound) => onSettings({ teamRound })}
          />
          {s.teamRound && (
            <div className={styles.narrowInput}>
              <Input
                label="Zeit für die Teamrunde (Sekunden)"
                hint="Runde 2: Besprechen und gemeinsam neu antworten."
                type="number"
                inputMode="numeric"
                min={10}
                max={600}
                step={5}
                value={s.teamRoundTime}
                disabled={disabled}
                onChange={(e) => {
                  const n = Math.round(Number(e.target.value))
                  if (Number.isFinite(n)) {
                    onSettings({ teamRoundTime: Math.min(600, Math.max(10, n)) })
                  }
                }}
              />
            </div>
          )}
        </>
      )}
    </div>
  )
}

function PresetPicker({
  presets,
  presetId,
  onPreset,
  showTeams,
  disabled,
}: {
  presets: TeamPreset[] | null
  presetId: string | null
  onPreset(id: string | null): void
  showTeams: boolean
  disabled: boolean
}) {
  if (presets === null) return <p className={styles.muted}>Lade Team-Listen …</p>
  if (presets.length === 0) {
    return (
      <p className={styles.notice}>
        Noch keine Team-Listen. <Link to="/host/teams">Team-Liste anlegen</Link>
      </p>
    )
  }
  const preset = presets.find((p) => p.id === presetId) ?? null
  return (
    <div className={styles.group}>
      <label className={styles.selectField}>
        <span className={styles.selectLabel}>Team-Liste</span>
        <select
          className={styles.select}
          value={presetId ?? ''}
          disabled={disabled}
          onChange={(e) => onPreset(e.target.value || null)}
        >
          <option value="">– bitte wählen –</option>
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({presetCodes(p.teams).length} Kürzel)
            </option>
          ))}
        </select>
      </label>
      {preset && showTeams && (
        <ul className={styles.presetTeams}>
          {preset.teams.map((t, i) => (
            <li key={i}>
              <Animal kind={t.icon} color={`var(--${t.color})`} size={28} />
              <strong>{t.name}</strong>
              <span className={styles.muted}>{t.members.length} Kürzel</span>
            </li>
          ))}
        </ul>
      )}
      {preset && !showTeams && (
        <p className={styles.muted}>
          Die SuS wählen beim Beitreten ihr Kürzel aus {presetCodes(preset.teams).length} Kürzeln.
        </p>
      )}
      <p className={styles.muted}>
        <Link to="/host/teams">Team-Listen bearbeiten</Link>
      </p>
    </div>
  )
}
