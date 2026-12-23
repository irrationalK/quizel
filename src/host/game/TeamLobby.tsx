import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { useRef, useState, type HTMLAttributes, type ReactNode } from 'react'
import type { PlayerRow, TeamRow } from '../../core/backend'
import { Animal } from '../../ui'
import { useGlide } from '../../ui/useGlide'
import styles from './TeamLobby.module.css'

const NONE = 'none'

type Props = {
  teams: TeamRow[]
  /** aktive (nicht entfernte) Spieler */
  players: PlayerRow[]
  /** Namen zeigen (sonst nur Anzahl) */
  showNames: boolean
  /** Spalte „ohne Team“ auch leer zeigen (Zuteilung von Hand) */
  showUnassigned: boolean
  onMove(playerId: string, teamId: string | null): void
}

/** Lobby im Teammodus: Spieler nach Teams, per Drag & Drop umsortierbar (CLAUDE.md 6.4). */
export function TeamLobby({ teams, players, showNames, showUnassigned, onMove }: Props) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))
  const [dragging, setDragging] = useState<PlayerRow | null>(null)
  // Namen gleiten in ihr Team; gerade von Hand abgelegte ploppen dort nur auf
  const columns = useRef<HTMLDivElement>(null)
  const placed = useRef<string | null>(null)
  useGlide(columns, placed)
  const known = new Set(teams.map((t) => t.id))
  const unassigned = players.filter((p) => !p.teamId || !known.has(p.teamId))

  function onDragStart(e: DragStartEvent) {
    setDragging(players.find((p) => p.id === e.active.id) ?? null)
  }

  function onDragEnd(e: DragEndEvent) {
    setDragging(null)
    if (!e.over) return
    const player = players.find((p) => p.id === e.active.id)
    const target = e.over.id === NONE ? null : String(e.over.id)
    if (player && (player.teamId ?? null) !== target) {
      placed.current = player.id
      onMove(player.id, target)
    }
  }

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragging(null)}
    >
      <div ref={columns} className={styles.columns}>
        {(showUnassigned || unassigned.length > 0) && (
          <Column id={NONE} title="ohne Team" color="sand" icon={null}>
            <Members players={unassigned} showNames={showNames} />
          </Column>
        )}
        {teams.map((t) => (
          <Column key={t.id} id={t.id} title={t.name} color={t.color} icon={t.icon}>
            <Members players={players.filter((p) => p.teamId === t.id)} showNames={showNames} />
          </Column>
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {dragging && <ChipFace player={dragging} className={styles.lifted} />}
      </DragOverlay>
    </DndContext>
  )
}

function Column({
  id,
  title,
  color,
  icon,
  children,
}: {
  id: string
  title: string
  color: string | null
  icon: string | null
  children: ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <section
      ref={setNodeRef}
      className={[styles.column, isOver && styles.over].filter(Boolean).join(' ')}
      style={{ ['--team' as string]: `var(--${color ?? 'sand'})` }}
      data-glide-group={id}
      aria-label={id === NONE ? 'ohne Team' : `Team ${title}`}
    >
      <header className={styles.head}>
        {icon && <Animal kind={icon} color="var(--paper)" size="1.8em" />}
        <span className={styles.title}>{title}</span>
      </header>
      {children}
    </section>
  )
}

function Members({ players, showNames }: { players: PlayerRow[]; showNames: boolean }) {
  if (!showNames) {
    return (
      <p className={styles.count} aria-live="polite">
        {players.length}
      </p>
    )
  }
  return (
    <ul className={styles.members}>
      {players.map((p) => (
        <li key={p.id} data-glide={p.id}>
          <Chip player={p} />
        </li>
      ))}
      {players.length === 0 && <li className={styles.empty}>noch niemand</li>}
    </ul>
  )
}

function Chip({ player }: { player: PlayerRow }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: player.id })
  return (
    <ChipFace
      player={player}
      ref={setNodeRef}
      className={isDragging ? styles.ghost : undefined}
      {...listeners}
      {...attributes}
      aria-roledescription="verschiebbarer Spieler"
    />
  )
}

function ChipFace({
  player,
  className,
  ...rest
}: { player: PlayerRow; className?: string; ref?: (el: HTMLElement | null) => void } & Omit<
  HTMLAttributes<HTMLSpanElement>,
  'className'
>) {
  return (
    <span className={[styles.chip, className].filter(Boolean).join(' ')} {...rest}>
      <Animal kind={player.avatar} size="1.4em" />
      {player.nickname}
    </span>
  )
}
