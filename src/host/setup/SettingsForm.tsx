import type { ReactNode } from 'react'
import { resolveSettings, settingsForAnonymity, type GameSettings } from '../../core/settings'
import { ANONYMITY_LABEL, LEADERBOARD_LABEL } from './setupSummary'
import { Input, Segmented, Toggle } from '../../ui'
import styles from './Setup.module.css'

/** Gemeinsame Props der Einstellungs-Felder (Wert unaufgelöst, angezeigt wird der aufgelöste) */
export type FieldProps = {
  value: GameSettings
  onChange(next: GameSettings): void
  disabled?: boolean
  /** Spielmodus: im Teammodus kommen Kürzel nur über die Team-Zuteilung */
  mode?: 'single' | 'team'
  /** Spiel nutzt eine Kürzel-Liste: vollständige Anonymität nicht mehr wählbar */
  rosterLocked?: boolean
}

const ANONYMITY_HINT: Record<GameSettings['anonymity'], string> = {
  off: 'Namen erscheinen in Lobby, Rangliste und Podium.',
  beamer: 'Am Beamer keine Namen. Du siehst die Ergebnisse trotzdem pro Person.',
  full: 'Keine Namen, SuS bekommen Zufallsnamen. Auswertung nur zusammengefasst.',
}

export function AnonymityField({ value, onChange, disabled = false, rosterLocked }: FieldProps) {
  const s = resolveSettings(value)
  return (
    <Segmented
      label="Anonymität"
      hint={ANONYMITY_HINT[s.anonymity]}
      value={s.anonymity}
      disabled={disabled}
      options={[
        { value: 'off', label: ANONYMITY_LABEL.off },
        { value: 'beamer', label: ANONYMITY_LABEL.beamer },
        { value: 'full', label: ANONYMITY_LABEL.full, disabled: rosterLocked },
      ]}
      onChange={(a) => onChange(settingsForAnonymity(value, a))}
    />
  )
}

/** Punkte an/aus; Rangliste und Schnelligkeit (und `extra`) nur, wenn Punkte an sind */
export function ScoringFields({
  value,
  onChange,
  disabled = false,
  mode = 'single',
  extra,
  toggleOnly = false,
}: FieldProps & { extra?: ReactNode; toggleOnly?: boolean }) {
  const s = resolveSettings(value)
  const set = (patch: Partial<GameSettings>) => onChange({ ...value, ...patch })
  return (
    <>
      <Toggle
        label="Punkte vergeben"
        hint={
          s.scoring
            ? 'Punkte, Rangliste und Podium.'
            : 'Aus: nur richtig/falsch und Rückmeldung, keine Rangliste.'
        }
        checked={s.scoring}
        disabled={disabled}
        onChange={(scoring) => set({ scoring })}
      />
      {!toggleOnly && s.scoring && (
        <>
          <Segmented
            label="Rangliste zeigen"
            value={s.showLeaderboard}
            disabled={disabled}
            options={[
              { value: 'every', label: LEADERBOARD_LABEL.every },
              { value: 'end', label: LEADERBOARD_LABEL.end },
              { value: 'never', label: LEADERBOARD_LABEL.never },
            ]}
            onChange={(showLeaderboard) => set({ showLeaderboard })}
          />
          <Toggle
            label="Schnelligkeit zählt"
            hint={
              mode === 'team' && s.teamRound
                ? 'Zählt nur in Runde 2. Bei der Teamrunde besser aus – Besprechen braucht Zeit.'
                : 'Schneller richtig = mehr Punkte.'
            }
            checked={s.speedPoints}
            disabled={disabled}
            onChange={(speedPoints) => set({ speedPoints })}
          />
          {extra}
        </>
      )}
    </>
  )
}

export function TimeField({ value, onChange, disabled = false }: FieldProps) {
  const s = resolveSettings(value)
  return (
    <div className={styles.narrowInput}>
      <Input
        label="Zeit pro Frage (Sekunden)"
        hint="Wenn die Frage keine eigene Zeit hat."
        type="number"
        inputMode="numeric"
        min={5}
        max={600}
        step={5}
        value={s.defaultTimeLimit}
        disabled={disabled}
        onChange={(e) => {
          const n = Math.round(Number(e.target.value))
          if (Number.isFinite(n)) {
            onChange({ ...value, defaultTimeLimit: Math.min(600, Math.max(5, n)) })
          }
        }}
      />
    </div>
  )
}

/** Spitznamen frei/Zufall (im Einzelspiel auch „aus Kursliste“) */
export function NamesField({ value, onChange, disabled = false, mode = 'single' }: FieldProps) {
  const s = resolveSettings(value)
  if (mode === 'team' && s.teamAssignment === 'roster') {
    return <p className={styles.muted}>Bei Team-Listen ist der Spitzname das Kürzel.</p>
  }
  return (
    <Segmented
      label="Namen"
      value={mode === 'team' && s.nicknameMode === 'roster' ? 'free' : s.nicknameMode}
      disabled={disabled || s.anonymity === 'full'}
      hint={
        s.anonymity === 'full'
          ? 'Bei vollständiger Anonymität gibt es immer Zufallsnamen.'
          : undefined
      }
      options={[
        { value: 'free', label: 'frei wählbar' },
        { value: 'generated', label: 'Zufallsnamen' },
        ...(mode === 'single' ? [{ value: 'roster' as const, label: 'aus Kursliste' }] : []),
      ]}
      onChange={(nicknameMode) => onChange({ ...value, nicknameMode })}
    />
  )
}

/** Selten genutzte Schalter (in „Spiel einrichten“ eingeklappt) */
export function MoreFields({ value, onChange, disabled = false }: FieldProps) {
  const s = resolveSettings(value)
  const set = (patch: Partial<GameSettings>) => onChange({ ...value, ...patch })
  return (
    <>
      <Toggle
        label="Frage auch auf dem Handy zeigen"
        hint="Aus: Aufgabe und Antworttexte nur am Beamer, am Handy nur die Buchstaben."
        checked={s.showQuestionOnDevice}
        disabled={disabled}
        onChange={(showQuestionOnDevice) => set({ showQuestionOnDevice })}
      />
      <Toggle
        label="Antworten mischen"
        hint="Jedes Handy zeigt die Antworten in eigener Reihenfolge."
        checked={s.shuffleOptions}
        disabled={disabled || !s.showQuestionOnDevice}
        onChange={(shuffleOptions) => set({ shuffleOptions })}
      />
      <Toggle
        label="Sicherheitsabfrage"
        hint="Nach der Antwort: sicher, unsicher oder geraten? Nur für die Auswertung, ohne Einfluss auf Punkte."
        checked={s.confidence !== 'off'}
        disabled={disabled}
        onChange={(on) => set({ confidence: on ? 'ask' : 'off' })}
      />
      <Toggle
        label="Späteres Beitreten erlauben"
        checked={s.allowLateJoin}
        disabled={disabled}
        onChange={(allowLateJoin) => set({ allowLateJoin })}
      />
    </>
  )
}

type Props = FieldProps & {
  /** 'lobby': nur die Schalter, die sich vor dem Start noch ändern lassen (CLAUDE.md 6.5) */
  variant?: 'full' | 'lobby'
}

/** Spiel-Einstellungen am Stück (CLAUDE.md 6.3) – für die Lobby und die Standards im Editor */
export function SettingsForm({ variant = 'full', ...field }: Props) {
  if (variant === 'lobby') {
    return (
      <div className={styles.form}>
        <div className={styles.group}>
          <ScoringFields {...field} toggleOnly />
          <AnonymityField {...field} />
        </div>
      </div>
    )
  }
  return (
    <div className={styles.form}>
      <div className={styles.group}>
        <h3 className={styles.heading}>Punkte</h3>
        <ScoringFields {...field} />
      </div>
      <div className={styles.group}>
        <h3 className={styles.heading}>Namen</h3>
        <NamesField {...field} />
        <AnonymityField {...field} />
      </div>
      <div className={styles.group}>
        <h3 className={styles.heading}>Ablauf</h3>
        <TimeField {...field} />
        <MoreFields {...field} />
      </div>
    </div>
  )
}
