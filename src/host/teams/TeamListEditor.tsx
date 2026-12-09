import { MAX_TEAMS } from '../../core/animals'
import { MIN_TEAMS, resizeTeams, type TeamSpec } from '../../core/teams'
import { Button } from '../../ui'
import { TeamFields } from './TeamFields'
import styles from './Teams.module.css'

type Props = {
  teams: TeamSpec[]
  onChange(next: TeamSpec[]): void
  withMembers?: boolean
  disabled?: boolean
}

/** Liste von 2–8 Teams bearbeiten. */
export function TeamListEditor({ teams, onChange, withMembers, disabled }: Props) {
  return (
    <div className={styles.teamList}>
      <ul className={styles.teams}>
        {teams.map((t, i) => (
          // Schlüssel mit Anzahl: nach dem Entfernen bauen sich die Felder neu auf
          <li key={`${teams.length}:${i}`}>
            <TeamFields
              team={t}
              index={i}
              withMembers={withMembers}
              disabled={disabled}
              onChange={(team) => onChange(teams.map((o, j) => (j === i ? team : o)))}
              onRemove={
                teams.length > MIN_TEAMS
                  ? () => onChange(teams.filter((_, j) => j !== i))
                  : undefined
              }
            />
          </li>
        ))}
      </ul>
      {teams.length < MAX_TEAMS && (
        <Button
          tone="paper"
          size="sm"
          disabled={disabled}
          onClick={() => onChange(resizeTeams(teams, teams.length + 1))}
        >
          + Team hinzufügen
        </Button>
      )}
    </div>
  )
}
