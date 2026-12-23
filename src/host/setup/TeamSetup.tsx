import { Link } from 'react-router-dom'
import { resolveSettings, type GameSettings } from '../../core/settings'
import { courseCodes, type CourseList } from '../../core/courses'
import {
  presetCodes,
  settingsForMode,
  usesCourseList,
  type TeamPreset,
  type TeamSpec,
} from '../../core/teams'
import { Animal, Input, Loading, Segmented, Toggle } from '../../ui'
import { TeamListEditor } from '../teams/TeamListEditor'
import { AnonymityField, NamesField, type FieldProps } from './SettingsForm'
import styles from './Setup.module.css'

export type GameMode = 'single' | 'team'

type Props = {
  mode: GameMode
  onMode(mode: GameMode): void
  /** Wahl der Lehrkraft (unaufgelöst) */
  value: GameSettings
  onChange(next: GameSettings): void
  teams: TeamSpec[]
  onTeams(teams: TeamSpec[]): void
  presets: TeamPreset[] | null
  presetId: string | null
  onPreset(id: string | null): void
  courses?: CourseList[] | null
  courseId?: string | null
  onCourse?(id: string | null): void
  disabled?: boolean
}

const ASSIGNMENT_HINT: Record<GameSettings['teamAssignment'], string> = {
  choose: 'Die SuS wählen beim Beitreten selbst ein Team.',
  random: 'Jede Person kommt gleich beim Beitreten ins gerade kleinste Team.',
  roster: 'Die SuS wählen ihr Kürzel aus einer Team-Liste und landen im richtigen Team.',
  manual:
    'Die SuS treten ohne Team bei. Wenn alle da sind, verteilst du sie per Klick zufällig oder ziehst sie von Hand.',
}

/** Abschnitt „Wer spielt?“: Spielmodus, Zuteilung bzw. Namen samt Liste, Anonymität (CLAUDE.md 6.4) */
export function WhoFields({
  mode,
  onMode,
  value,
  onChange,
  teams,
  onTeams,
  presets,
  presetId,
  onPreset,
  courses = null,
  courseId = null,
  onCourse = () => {},
  disabled = false,
}: Props) {
  const s = resolveSettings(settingsForMode(value, mode))
  const fullyAnonymous = s.anonymity === 'full'
  const needsPreset = mode === 'team' && s.teamAssignment === 'roster'
  const needsCourse = usesCourseList(mode, s)
  const field = { value, onChange, disabled, mode }

  return (
    <>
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
            { value: 'random', label: 'zufällig beim Beitreten' },
            { value: 'roster', label: 'nach Team-Liste', disabled: fullyAnonymous },
            { value: 'manual', label: 'in der Lobby' },
          ]}
          onChange={(teamAssignment) => onChange({ ...value, teamAssignment })}
        />
      )}

      {needsPreset && (
        <div className={styles.nested}>
          <PresetPicker
            presets={presets}
            presetId={presetId}
            onPreset={onPreset}
            disabled={disabled}
          />
        </div>
      )}

      {mode === 'team' && !needsPreset && (
        <div className={styles.nestedPlain}>
          <TeamListEditor teams={teams} onChange={onTeams} disabled={disabled} />
        </div>
      )}

      {!needsPreset && <NamesField {...field} />}

      {needsCourse && (
        <div className={styles.nested}>
          <CoursePicker
            courses={courses}
            courseId={courseId}
            onCourse={onCourse}
            disabled={disabled}
          />
        </div>
      )}

      <AnonymityField {...field} />
    </>
  )
}

/** Teampunkte (nur bei Punkten im Teamspiel) */
export function TeamScoringField({ value, onChange, disabled = false }: FieldProps) {
  const s = resolveSettings(value)
  return (
    <Segmented
      label="Teampunkte"
      hint={
        s.teamScoring === 'avg'
          ? 'Durchschnitt der Mitglieder – fair bei ungleich großen Teams.'
          : 'Summe der Mitglieder – größere Teams sammeln mehr.'
      }
      value={s.teamScoring}
      disabled={disabled}
      options={[
        { value: 'avg', label: 'Durchschnitt' },
        { value: 'sum', label: 'Summe' },
      ]}
      onChange={(teamScoring) => onChange({ ...value, teamScoring })}
    />
  )
}

/** Teamrunde (6.6) mit eigener Zeit */
export function TeamRoundFields({ value, onChange, disabled = false }: FieldProps) {
  const s = resolveSettings(value)
  return (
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
        onChange={(teamRound) => onChange({ ...value, teamRound })}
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
                onChange({ ...value, teamRoundTime: Math.min(600, Math.max(10, n)) })
              }
            }}
          />
        </div>
      )}
    </>
  )
}

function PresetPicker({
  presets,
  presetId,
  onPreset,
  disabled,
}: {
  presets: TeamPreset[] | null
  presetId: string | null
  onPreset(id: string | null): void
  disabled: boolean
}) {
  if (presets === null) return <Loading label="Lade Team-Listen …" shape="field" />
  if (presets.length === 0) {
    return (
      <p className={styles.notice}>
        Noch keine Team-Listen. <Link to="/host/teams?art=team">Team-Liste anlegen</Link>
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
      {preset && (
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
      <p className={styles.muted}>Bei Team-Listen ist der Spitzname das Kürzel.</p>
      <p className={styles.muted}>
        <Link to="/host/teams?art=team">Team-Listen bearbeiten</Link>
      </p>
    </div>
  )
}

function CoursePicker({
  courses,
  courseId,
  onCourse,
  disabled,
}: {
  courses: CourseList[] | null
  courseId: string | null
  onCourse(id: string | null): void
  disabled: boolean
}) {
  if (courses === null) return <Loading label="Lade Kurslisten …" shape="field" />
  if (courses.length === 0) {
    return (
      <p className={styles.notice}>
        Noch keine Kurslisten. <Link to="/host/teams">Kursliste anlegen</Link>
      </p>
    )
  }
  const course = courses.find((c) => c.id === courseId) ?? null
  return (
    <div className={styles.group}>
      <label className={styles.selectField}>
        <span className={styles.selectLabel}>Kursliste</span>
        <select
          className={styles.select}
          value={courseId ?? ''}
          disabled={disabled}
          onChange={(e) => onCourse(e.target.value || null)}
        >
          <option value="">– bitte wählen –</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({courseCodes(c.members).length} Namen)
            </option>
          ))}
        </select>
      </label>
      {course && (
        <p className={styles.muted}>
          Die SuS tippen beim Beitreten ihren Namen an. Falsch gewählt? In der Lobby kannst du
          tauschen.
        </p>
      )}
      <p className={styles.muted}>
        <Link to="/host/teams">Kurslisten bearbeiten</Link>
      </p>
    </div>
  )
}
