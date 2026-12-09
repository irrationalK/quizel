import { useId, useState } from 'react'
import { ANIMALS, ANIMAL_COLORS } from '../../core/animals'
import { formatCodes, parseCodes, TEAM_NAME_MAX, type TeamSpec } from '../../core/teams'
import { Animal, Button } from '../../ui'
import { COLOR_LABELS } from './labels'
import styles from './Teams.module.css'

type Props = {
  team: TeamSpec
  index: number
  onChange(next: TeamSpec): void
  onRemove?: () => void
  /** Kürzel-Feld zeigen */
  withMembers?: boolean
  disabled?: boolean
}

/** Ein Team bearbeiten: Tier, Farbe, Name und ggf. Kürzel. */
export function TeamFields({ team, index, onChange, onRemove, withMembers, disabled }: Props) {
  const id = useId()
  const [picking, setPicking] = useState(false)
  // Kürzel als Text halten, damit Kommas beim Tippen stehen bleiben
  const [codesText, setCodesText] = useState(() => formatCodes(team.members ?? []))
  const set = (patch: Partial<TeamSpec>) => onChange({ ...team, ...patch })
  const color = `var(--${team.color})`

  return (
    <fieldset className={styles.team} style={{ ['--team' as string]: color }} disabled={disabled}>
      <legend className={styles.visuallyHidden}>Team {index + 1}</legend>
      <div className={styles.teamHead}>
        <button
          type="button"
          className={styles.animalButton}
          aria-expanded={picking}
          aria-controls={`${id}-animals`}
          aria-label={`Tier ändern (jetzt: ${ANIMALS.find((a) => a.key === team.icon)?.name ?? '–'})`}
          onClick={() => setPicking((p) => !p)}
        >
          <Animal kind={team.icon} color={color} size={44} />
        </button>
        <label className={styles.nameField}>
          <span className={styles.visuallyHidden}>Name von Team {index + 1}</span>
          <input
            className={styles.nameInput}
            value={team.name}
            maxLength={TEAM_NAME_MAX}
            placeholder={`Team ${index + 1}`}
            onChange={(e) => set({ name: e.target.value })}
          />
        </label>
        {onRemove && (
          <Button
            tone="red-soft"
            size="sm"
            onClick={onRemove}
            aria-label={`Team ${index + 1} entfernen`}
          >
            ✕
          </Button>
        )}
      </div>

      {picking && (
        <div id={`${id}-animals`} className={styles.picker}>
          <div className={styles.animalGrid} role="group" aria-label="Tier">
            {ANIMALS.map((a) => (
              <button
                key={a.key}
                type="button"
                className={styles.animalOption}
                aria-pressed={team.icon === a.key}
                title={a.name}
                aria-label={a.name}
                onClick={() => {
                  // Standardname mitwechseln, solange er nicht selbst geändert wurde
                  const oldDefault = ANIMALS.find((o) => o.key === team.icon)?.plural
                  const name = !team.name.trim() || team.name === oldDefault ? a.plural : team.name
                  set({ icon: a.key, name })
                  setPicking(false)
                }}
              >
                <Animal kind={a.key} color={color} size={36} />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={styles.swatches} role="radiogroup" aria-label={`Farbe von Team ${index + 1}`}>
        {ANIMAL_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={team.color === c}
            aria-label={COLOR_LABELS[c]}
            title={COLOR_LABELS[c]}
            className={styles.swatch}
            style={{ background: `var(--${c})` }}
            onClick={() => set({ color: c })}
          />
        ))}
      </div>

      {withMembers && (
        <label className={styles.codes}>
          <span className={styles.codesLabel}>
            Kürzel <span className={styles.count}>({(team.members ?? []).length})</span>
          </span>
          <textarea
            className={styles.codesInput}
            rows={2}
            value={codesText}
            placeholder="z. B. AB, CD, EF"
            onChange={(e) => {
              setCodesText(e.target.value)
              set({ members: parseCodes(e.target.value) })
            }}
            onBlur={() => setCodesText(formatCodes(team.members ?? []))}
          />
        </label>
      )}
    </fieldset>
  )
}
