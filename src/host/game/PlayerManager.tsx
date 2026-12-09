import { useEffect, useRef, useState, type FormEvent } from 'react'
import { NICKNAME_MAX, type PlayerRow, type TeamRow } from '../../core/backend'
import { Button, Input } from '../../ui'
import styles from './PlayerManager.module.css'

type Props = {
  players: PlayerRow[]
  /** Hinweis, dass Namen am Beamer sonst verborgen sind */
  anonymous: boolean
  onKick(playerId: string): Promise<void>
  onRename(playerId: string, nickname: string): Promise<void>
  /** Teammodus: Teams zur Auswahl */
  teams?: TeamRow[]
  onTeam?(playerId: string, teamId: string | null): Promise<void>
  onClose(): void
}

/** Spieler entfernen und umbenennen (Lehrkraft). */
export function PlayerManager({
  players,
  anonymous,
  onKick,
  onRename,
  teams = [],
  onTeam,
  onClose,
}: Props) {
  const active = players.filter((p) => !p.kicked)
  const [editing, setEditing] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    dialogRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      // Leertaste/F sollen hier nicht das Spiel steuern
      e.stopPropagation()
    }
    const el = dialogRef.current
    el?.addEventListener('keydown', onKey)
    return () => el?.removeEventListener('keydown', onKey)
  }, [onClose])

  async function rename(e: FormEvent, playerId: string) {
    e.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      await onRename(playerId, name)
      setEditing(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Umbenennen hat nicht geklappt.')
    } finally {
      setBusy(false)
    }
  }

  async function kick(p: PlayerRow) {
    if (
      !window.confirm(
        `„${p.nickname}“ aus dem Spiel entfernen? Das Gerät kann nicht wieder beitreten.`,
      )
    ) {
      return
    }
    setBusy(true)
    try {
      await onKick(p.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Entfernen hat nicht geklappt.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Spieler verwalten"
        tabIndex={-1}
        className={styles.dialog}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.head}>
          <h2>Spieler ({active.length})</h2>
          <Button tone="paper" size="sm" onClick={onClose}>
            Schließen
          </Button>
        </div>
        {anonymous && (
          <p className={styles.warning}>
            Achtung: Diese Liste zeigt Namen – sie ist am Beamer sichtbar.
          </p>
        )}
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        {active.length === 0 ? (
          <p className={styles.muted}>Noch niemand beigetreten.</p>
        ) : (
          <ul className={styles.list}>
            {active.map((p) => (
              <li key={p.id} className={styles.row}>
                {editing === p.id ? (
                  <form className={styles.renameForm} onSubmit={(e) => void rename(e, p.id)}>
                    <Input
                      label={`Neuer Name für „${p.nickname}“`}
                      value={name}
                      maxLength={NICKNAME_MAX}
                      autoFocus
                      onChange={(e) => setName(e.target.value)}
                    />
                    <Button type="submit" size="sm" disabled={busy}>
                      Speichern
                    </Button>
                    <Button tone="paper" size="sm" onClick={() => setEditing(null)}>
                      Abbrechen
                    </Button>
                  </form>
                ) : (
                  <>
                    <span className={styles.name}>{p.nickname}</span>
                    {teams.length > 0 && onTeam && (
                      <select
                        className={styles.teamSelect}
                        aria-label={`Team von „${p.nickname}“`}
                        value={teams.some((t) => t.id === p.teamId) ? (p.teamId ?? '') : ''}
                        disabled={busy}
                        onChange={(e) => {
                          setError(undefined)
                          onTeam(p.id, e.target.value || null).catch((err: unknown) =>
                            setError(
                              err instanceof Error
                                ? err.message
                                : 'Team ändern hat nicht geklappt.',
                            ),
                          )
                        }}
                      >
                        <option value="">ohne Team</option>
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    )}
                    <Button
                      tone="paper"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        setEditing(p.id)
                        setName(p.nickname)
                        setError(undefined)
                      }}
                    >
                      Umbenennen
                    </Button>
                    <Button tone="red-soft" size="sm" disabled={busy} onClick={() => void kick(p)}>
                      Entfernen
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
