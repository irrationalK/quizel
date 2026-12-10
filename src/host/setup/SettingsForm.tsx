import { resolveSettings, settingsForAnonymity, type GameSettings } from '../../core/settings'
import { Input, Segmented, Toggle } from '../../ui'
import styles from './Setup.module.css'

type Props = {
  /** Wahl der Lehrkraft (unaufgelöst); angezeigt wird der aufgelöste Wert */
  value: GameSettings
  onChange(next: GameSettings): void
  /** 'lobby': nur die Schalter, die sich vor dem Start noch ändern lassen (CLAUDE.md 6.5) */
  variant?: 'full' | 'lobby'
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

/** Spiel-Einstellungen (CLAUDE.md 6.3). Abhängige Felder werden ausgegraut. */
export function SettingsForm({
  value,
  onChange,
  variant = 'full',
  disabled = false,
  mode = 'single',
  rosterLocked = false,
}: Props) {
  const set = (patch: Partial<GameSettings>) => onChange({ ...value, ...patch })
  const s = resolveSettings(value)
  const noScoring = !s.scoring

  return (
    <div className={styles.form}>
      <div className={styles.group}>
        <Toggle
          label="Punkte"
          hint={
            s.scoring
              ? 'Punkte, Rangliste und Podium.'
              : 'Keine Punkte und keine Rangliste – nur richtig/falsch und Rückmeldung.'
          }
          checked={s.scoring}
          disabled={disabled}
          onChange={(scoring) => set({ scoring })}
        />
        <Segmented
          label="Anonymität"
          hint={ANONYMITY_HINT[s.anonymity]}
          value={s.anonymity}
          disabled={disabled}
          options={[
            { value: 'off', label: 'Namen zeigen' },
            { value: 'beamer', label: 'anonym am Beamer' },
            { value: 'full', label: 'vollständig anonym', disabled: rosterLocked },
          ]}
          onChange={(a) => onChange(settingsForAnonymity(value, a))}
        />
      </div>

      {variant === 'full' && (
        <>
          <div className={styles.group}>
            <h3 className={styles.heading}>Punkte und Rangliste</h3>
            <Toggle
              label="Schnelligkeit zählt"
              hint={
                mode === 'team' && s.teamRound
                  ? 'Zählt nur in Runde 2. Bei der Teamrunde empfohlen: aus – Besprechen braucht Zeit.'
                  : 'Wer schneller richtig antwortet, bekommt mehr Punkte.'
              }
              checked={s.speedPoints}
              disabled={disabled || noScoring}
              onChange={(speedPoints) => set({ speedPoints })}
            />
            <Segmented
              label="Rangliste zeigen"
              value={s.showLeaderboard}
              disabled={disabled || noScoring}
              options={[
                { value: 'every', label: 'nach jeder Frage' },
                { value: 'end', label: 'nur am Ende' },
                { value: 'never', label: 'nie' },
              ]}
              onChange={(showLeaderboard) => set({ showLeaderboard })}
            />
          </div>

          <div className={styles.group}>
            <h3 className={styles.heading}>Ablauf</h3>
            <div className={styles.narrowInput}>
              <Input
                label="Zeit pro Frage (Sekunden)"
                hint="Gilt, wenn eine Frage keine eigene Zeit hat."
                type="number"
                inputMode="numeric"
                min={5}
                max={600}
                step={5}
                value={s.defaultTimeLimit}
                disabled={disabled}
                onChange={(e) => {
                  const n = Math.round(Number(e.target.value))
                  if (Number.isFinite(n)) set({ defaultTimeLimit: Math.min(600, Math.max(5, n)) })
                }}
              />
            </div>
            <Toggle
              label="Frage auch auf dem Handy zeigen"
              hint="Aus: Aufgabe und Antworttexte nur am Beamer, am Handy nur Farben und Formen."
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
          </div>

          <div className={styles.group}>
            <h3 className={styles.heading}>Namen</h3>
            {mode === 'team' && s.teamAssignment === 'roster' ? (
              <p className={styles.muted}>Bei Team-Listen ist der Spitzname das Kürzel.</p>
            ) : (
              <Segmented
                label="Spitznamen"
                value={mode === 'team' && s.nicknameMode === 'roster' ? 'free' : s.nicknameMode}
                disabled={disabled || s.anonymity === 'full'}
                hint={
                  s.anonymity === 'full'
                    ? 'Bei vollständiger Anonymität gibt es immer Zufallsnamen.'
                    : s.nicknameMode === 'roster' && mode === 'single'
                      ? 'Die SuS wählen ihr Kürzel aus einer Team-Liste (oben).'
                      : undefined
                }
                options={[
                  { value: 'free', label: 'frei wählbar' },
                  { value: 'generated', label: 'Zufallsnamen' },
                  ...(mode === 'single'
                    ? [{ value: 'roster' as const, label: 'Kürzel aus Liste' }]
                    : []),
                ]}
                onChange={(nicknameMode) => set({ nicknameMode })}
              />
            )}
          </div>
        </>
      )}
    </div>
  )
}
