import { useRef, useState, type PointerEvent } from 'react'
import { formatNumber } from '../../core/parseNumber'
import { Button } from '../../ui'
import type { PlayerViewProps } from '../types'
import { at, pinHint } from './distribution'
import styles from './Pin.module.css'
import { PinBoard } from './PinBoard'
import { fromUnit, toUnit, type Pin, type PinAnswer, type PinPublic } from './schema'
import { useDraft } from '../shared/useDraft'

/** Bis zu diesem Abstand (Bildschirmpunkte) gilt ein Tippen als „auf den Pin“ */
const HIT_RADIUS = 26
/** Ab dieser Bewegung wird aus Tippen ein Ziehen */
const DRAG_THRESHOLD = 6

type Drag = {
  index: number
  pointerId: number
  startX: number
  startY: number
  moved: boolean
  isNew: boolean
}

const round = (n: number) => Math.round(n * 1000) / 1000

export function PinPlayerView({
  data,
  disabled,
  onSubmit,
  initialAnswer,
  team,
  submitLabel,
  onDraft,
}: PlayerViewProps<PinPublic, PinAnswer>) {
  // Teamrunde: eigene Pins aus Runde 1 vorausgewählt
  const [pins, setPins] = useState<Pin[]>(() => (initialAnswer?.pins ?? []).slice(0, data.maxPins))
  const [drag, setDrag] = useState<Drag | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const layer = useRef<HTMLDivElement>(null)
  const board = data.board

  function unitFromEvent(e: PointerEvent): [number, number] {
    const rect = layer.current!.getBoundingClientRect()
    const u = (e.clientX - rect.left) / (rect.width || 1)
    const v = (e.clientY - rect.top) / (rect.height || 1)
    return [Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v))]
  }

  function pinAt(u: number, v: number): Pin {
    const p = fromUnit(board, u, v)
    return { x: round(p.x), y: round(p.y) }
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (disabled || drag) return
    const rect = layer.current!.getBoundingClientRect()
    const [u, v] = unitFromEvent(e)
    // nächster Pin in Fingerreichweite?
    let nearest = -1
    let best = HIT_RADIUS
    pins.forEach((p, i) => {
      const [pu, pv] = toUnit(board, p.x, p.y)
      const d = Math.hypot((pu - u) * rect.width, (pv - v) * rect.height)
      if (d <= best) {
        best = d
        nearest = i
      }
    })
    let index = nearest
    if (index < 0 && data.maxPins === 1 && pins.length === 1) {
      // nur ein Punkt erlaubt: Tippen an eine andere Stelle versetzt ihn
      setPins([pinAt(u, v)])
      setNotice(null)
      layer.current?.setPointerCapture?.(e.pointerId)
      setDrag({
        index: 0,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
        isNew: true,
      })
      return
    }
    if (index < 0) {
      if (pins.length >= data.maxPins) {
        setNotice(
          `Höchstens ${data.maxPins} ${data.maxPins === 1 ? 'Punkt' : 'Punkte'} – tippe einen Punkt an, um ihn zu entfernen.`,
        )
        return
      }
      index = pins.length
      setPins([...pins, pinAt(u, v)])
    }
    setNotice(null)
    layer.current?.setPointerCapture?.(e.pointerId)
    setDrag({
      index,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      isNew: nearest < 0,
    })
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!drag || e.pointerId !== drag.pointerId) return
    const moved =
      drag.moved || Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > DRAG_THRESHOLD
    if (!moved) return
    if (!drag.moved) setDrag({ ...drag, moved: true })
    const [u, v] = unitFromEvent(e)
    setPins((ps) => ps.map((p, i) => (i === drag.index ? pinAt(u, v) : p)))
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (!drag || e.pointerId !== drag.pointerId) return
    // Antippen eines vorhandenen Pins entfernt ihn
    if (!drag.moved && !drag.isNew) setPins((ps) => ps.filter((_, i) => i !== drag.index))
    setDrag(null)
  }

  const active = drag?.moved ? pins[drag.index] : null
  const activeUnit = active ? toUnit(board, active.x, active.y) : null

  useDraft<PinAnswer>(pins.length > 0 ? { pins } : null, onDraft)
  return (
    <div className={styles.wrap}>
      <p className={styles.hint}>
        {pinHint(data)} Tippen setzt, Ziehen verschiebt, erneutes Tippen entfernt.
      </p>
      <PinBoard board={board} variant="device">
        <div
          ref={layer}
          className={[styles.layer, !disabled && styles.interactive].filter(Boolean).join(' ')}
          role="application"
          aria-label={`Brett zum Anpinnen, ${pins.length} von ${data.maxPins} Punkten gesetzt`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => setDrag(null)}
          onContextMenu={(e) => e.preventDefault()}
        >
          {/* Teamrunde: Pins aller Teammitglieder aus Runde 1, blass und ohne Namen */}
          {team?.pins?.map((p, i) => {
            const [u, v] = toUnit(board, p.x, p.y)
            return (
              <span
                key={`t${i}`}
                className={styles.teamPin}
                style={at(u, v)}
                data-testid="team-pin"
              />
            )
          })}
          {activeUnit && (
            <>
              <span className={styles.crossX} style={{ top: `${activeUnit[1] * 100}%` }} />
              <span className={styles.crossY} style={{ left: `${activeUnit[0] * 100}%` }} />
              {board.kind === 'graph' && active && (
                <span
                  className={[styles.readout, activeUnit[1] < 0.2 && styles.readoutBelow]
                    .filter(Boolean)
                    .join(' ')}
                  style={at(activeUnit[0], activeUnit[1])}
                >
                  ({formatNumber(Math.round(active.x * 10) / 10)} |{' '}
                  {formatNumber(Math.round(active.y * 10) / 10)})
                </span>
              )}
            </>
          )}
          {pins.map((p, i) => {
            const [u, v] = toUnit(board, p.x, p.y)
            return (
              <span
                key={i}
                className={[styles.pin, drag?.index === i && drag.moved && styles.dragging]
                  .filter(Boolean)
                  .join(' ')}
                style={at(u, v)}
                data-testid="pin"
              >
                {i + 1}
              </span>
            )
          })}
        </div>
      </PinBoard>
      {notice && (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      )}
      <div className={styles.actions}>
        <Button
          tone="paper"
          size="lg"
          disabled={disabled || pins.length === 0}
          onClick={() => setPins([])}
        >
          Leeren
        </Button>
        <Button
          size="lg"
          disabled={disabled || pins.length === 0}
          onClick={() => onSubmit({ pins })}
        >
          {submitLabel ?? 'Abgeben'}
        </Button>
      </div>
    </div>
  )
}
