import { useEffect, useRef, useState, type FormEvent } from 'react'
import { NICKNAME_MAX, type PlayerRow, type TeamRow } from '../../core/backend'
import { Button, Input, useConfirm } from '../../ui'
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
  /** Einzelspiel mit Kursliste: nur Namen der Liste, vergebene werden getauscht */
  rosterCodes?: string[]
  onAssign?(playerId: string, code: string): Promise<unknown>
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
  rosterCodes = [],
  onAssign,
  onClose,
}: Props) {
  const active = players.filter((p) => !p.kicked)
  const fromList = rosterCodes.length > 0 && onAssign !== undefined
  const [editing, setEditing] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  const { confirm, dialog } = useConfirm()

  useEffect(() => {
    dialogRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      // Escape in der Rückfrage schließt nur die Rückfrage
      if (e.key === 'Escape' && !(e.target as Element | null)?.closest?.('dialog')) onClose()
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
      if (fromList) await onAssign!(playerId, name)
      else await onRename(playerId, name)
      setEditing(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Umbenennen hat nicht geklappt.')
    } finally {
      setBusy(false)
    }
  }

  async function kick(p: PlayerRow) {
    const ok = await confirm({
      title: `„${p.nickname}“ entfernen?`,
      message: 'Das Gerät kann danach nicht wieder beitreten.',
      confirmLabel: 'Entfernen',
      danger: true,
    })
    if (!ok) return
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
                    {fromList ? (
                      <RosterSelect
                        player={p}
                        players={players}
                        codes={rosterCodes}
                        value={name}
                        onChange={setName}
                      />
                    ) : (
                      <Input
                        label={`Neuer Name für „${p.nickname}“`}
                        value={name}
                        maxLength={NICKNAME_MAX}
                        autoFocus
                        onChange={(e) => setName(e.target.value)}
                      />
                    )}
                    <Button type="submit" size="sm" disabled={busy || name === p.nickname}>
                      {fromList && players.some((o) => o.id !== p.id && o.nickname === name)
                        ? 'Tauschen'
                        : 'Speichern'}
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
                      {fromList ? 'Namen ändern' : 'Umbenennen'}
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
        {dialog}
      </div>
    </div>
  )
}

/** Auswahl eines Namens der Kursliste; vergebene Namen werden getauscht */
function RosterSelect({
  player,
  players,
  codes,
  value,
  onChange,
}: {
  player: PlayerRow
  players: PlayerRow[]
  codes: string[]
  value: string
  onChange(code: string): void
}) {
  const holder = (code: string) => players.find((o) => o.id !== player.id && o.nickname === code)
  const other = holder(value)
  return (
    <label className={styles.rosterField}>
      <span className={styles.rosterLabel}>Name für „{player.nickname}“</span>
      <select
        className={styles.teamSelect}
        value={value}
        autoFocus
        onChange={(e) => onChange(e.target.value)}
      >
        {codes.map((c) => {
          const h = holder(c)
          return (
            <option key={c} value={c}>
              {c}
              {c === player.nickname ? ' (aktuell)' : h ? ' – vergeben, wird getauscht' : ''}
            </option>
          )
        })}
      </select>
      {other && (
        <span className={styles.rosterHint}>
          „{player.nickname}“ und „{other.nickname}“ tauschen die Namen.
        </span>
      )}
    </label>
  )
}
