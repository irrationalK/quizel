import { useEffect, useState, type ReactNode } from 'react'
import { startIndexFor } from '../../core/gameFlow'
import { resolveSettings, type GameSettings, type PartialSettings } from '../../core/settings'
import type { BaseQuestion } from '../../core/types'
import { courseCodes, type CourseList } from '../../core/courses'
import {
  buildGameSetup,
  resizeTeams,
  settingsForMode,
  validateTeams,
  type GameSetup,
  type TeamPreset,
  type TeamSpec,
} from '../../core/teams'
import { listCourseLists } from '../../lib/courseLists'
import { listTeamPresets } from '../../lib/teamPresets'
import { Button, Card, Sticker } from '../../ui'
import { MoreFields, ScoringFields, TimeField } from './SettingsForm'
import { changedMoreSettings, setupSummary } from './setupSummary'
import styles from './Setup.module.css'
import { TeamRoundFields, TeamScoringField, WhoFields, type GameMode } from './TeamSetup'

type Props = {
  /** Standard-Einstellungen des Quiz */
  initialSettings: PartialSettings
  busy: boolean
  submitLabel: string
  onSubmit(settings: GameSettings, setup: GameSetup): void
  /** Fragen des Quiz – für „Beginnen bei Frage …“ */
  questions?: readonly BaseQuestion[]
  /** zusätzliche Felder im Abschnitt „Ablauf“ (z. B. simulierte Mitspieler) */
  children?: ReactNode
  /** Hinweis unter dem Knopf */
  note?: ReactNode
}

/** Kurzer Text einer Frage für die Auswahl (ohne Formel-Zeichen) */
function questionLabel(q: BaseQuestion, index: number): string {
  const raw = ((q as { title?: string }).title || q.prompt || '').replace(/[$*\\]/g, '').trim()
  const short = raw.length > 60 ? `${raw.slice(0, 57).trimEnd()} …` : raw
  return short ? `${index + 1}. ${short}` : `${index + 1}.`
}

/** Modus, Teams und Einstellungen eines Spiels – für „Spiel einrichten“ und den Testmodus */
export function GameSetupForm({
  initialSettings,
  busy,
  submitLabel,
  onSubmit,
  questions = [],
  children,
  note,
}: Props) {
  const [settings, setSettings] = useState<GameSettings>(() => resolveSettings(initialSettings))
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<GameMode>('single')
  const [teams, setTeams] = useState<TeamSpec[]>(() => resizeTeams([], 4))
  const [presets, setPresets] = useState<TeamPreset[] | null>(null)
  const [presetId, setPresetId] = useState<string | null>(null)
  const [courses, setCourses] = useState<CourseList[] | null>(null)
  const [courseId, setCourseId] = useState<string | null>(null)
  const [problems, setProblems] = useState<string[]>([])

  // Team- bzw. Kurslisten erst laden, wenn sie gebraucht werden
  const resolved = resolveSettings(settingsForMode(settings, mode))
  const needsPresets = mode === 'team' && resolved.teamAssignment === 'roster'
  const needsCourses = mode === 'single' && resolved.nicknameMode === 'roster'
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
  useEffect(() => {
    if (!needsCourses || courses !== null) return
    let active = true
    listCourseLists().then(
      (list) => {
        if (!active) return
        setCourses(list)
        if (list.length === 1) setCourseId(list[0].id)
      },
      (e: unknown) => {
        if (!active) return
        setCourses([])
        setError(e instanceof Error ? e.message : String(e))
      },
    )
    return () => {
      active = false
    }
  }, [needsCourses, courses])

  /** Prüft die Eingaben; gibt das Setup für create_game zurück oder null */
  function prepare(effective: GameSettings) {
    const issues: string[] = []
    let used: TeamSpec[] = teams
    let codes: string[] = []
    if (needsPresets) {
      const preset = presets?.find((p) => p.id === presetId) ?? null
      if (!preset) issues.push('Bitte wähle eine Team-Liste.')
      else {
        used = preset.teams
        issues.push(...validateTeams(used, true))
      }
    } else if (needsCourses) {
      const course = courses?.find((c) => c.id === courseId) ?? null
      if (!course) issues.push('Bitte wähle eine Kursliste.')
      else {
        codes = courseCodes(course.members)
        if (codes.length === 0) issues.push('Die Kursliste enthält keine Namen.')
      }
    } else if (mode === 'team') {
      issues.push(...validateTeams(used, false))
    }
    setProblems(issues)
    return issues.length > 0 ? null : buildGameSetup(mode, effective, used, codes)
  }

  function submit() {
    const effective = resolveSettings(settingsForMode(settings, mode))
    const setup = prepare(effective)
    if (setup) onSubmit(effective, setup)
  }

  const field = { value: settings, onChange: setSettings, disabled: busy, mode }
  const summary = setupSummary({
    mode,
    settings: resolved,
    teamCount: teams.length,
    presetName: presets?.find((p) => p.id === presetId)?.name ?? null,
    courseName: courses?.find((c) => c.id === courseId)?.name ?? null,
    questionCount: questions.length,
  })
  const changed = changedMoreSettings(settings)

  return (
    <div className={styles.layout}>
      <div className={styles.sections}>
        {error && (
          <div role="alert" className={styles.error}>
            {error}
          </div>
        )}
        <Section n={1} title="Wer spielt?">
          <WhoFields
            mode={mode}
            onMode={setMode}
            value={settings}
            onChange={setSettings}
            teams={teams}
            onTeams={setTeams}
            presets={presets}
            presetId={presetId}
            onPreset={setPresetId}
            courses={courses}
            courseId={courseId}
            onCourse={setCourseId}
            disabled={busy}
          />
        </Section>
        <Section n={2} title="Punkte">
          <ScoringFields
            {...field}
            extra={mode === 'team' ? <TeamScoringField {...field} /> : undefined}
          />
        </Section>
        <Section n={3} title="Ablauf">
          <div className={styles.pair}>
            <TimeField {...field} />
            {questions.length > 1 && (
              <label className={styles.selectField}>
                <span className={styles.selectLabel}>Beginnen bei Frage</span>
                <select
                  className={styles.select}
                  value={startIndexFor(settings, questions.length)}
                  disabled={busy}
                  onChange={(e) => setSettings({ ...settings, startIndex: Number(e.target.value) })}
                >
                  {questions.map((q, i) => (
                    <option key={i} value={i}>
                      {questionLabel(q, i)}
                    </option>
                  ))}
                </select>
                <span className={styles.muted}>Die Fragen davor werden übersprungen.</span>
              </label>
            )}
          </div>
          {mode === 'team' && <TeamRoundFields {...field} />}
          {children}
        </Section>
        <details className={styles.more}>
          <summary>
            <span className={styles.moreText}>
              <strong>Weitere Einstellungen</strong>{' '}
              <span className={styles.moreHint}>
                – Handy-Anzeige, Mischen, Sicherheitsabfrage, späterer Beitritt
              </span>
            </span>
            {changed > 0 && (
              <Sticker tone="blue-soft" rotate={-2}>
                {changed} geändert
              </Sticker>
            )}
          </summary>
          <div className={styles.moreBody}>
            <MoreFields {...field} />
          </div>
        </details>
      </div>

      <aside className={styles.side} aria-label="Zusammenfassung">
        <div className={styles.summary}>
          <h2 className={styles.summaryTitle}>Zusammenfassung</h2>
          <dl className={styles.summaryList}>
            {summary.rows.map((r) => (
              <div key={r.label}>
                <dt>{r.label}</dt>
                <dd>{r.value}</dd>
              </div>
            ))}
          </dl>
          <p className={styles.summaryShort}>{summary.short}</p>
          {problems.length > 0 && (
            <ul role="alert" className={styles.error}>
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <Button size="lg" disabled={busy} onClick={submit} className={styles.submit}>
            {submitLabel}
          </Button>
          {note && <p className={styles.summaryNote}>{note}</p>}
        </div>
      </aside>
    </div>
  )
}

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <Card className={styles.section}>
      <h2 className={styles.sectionTitle}>
        <span className={styles.sectionNumber} aria-hidden="true">
          {n}
        </span>
        {title}
      </h2>
      {children}
    </Card>
  )
}
