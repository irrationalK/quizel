import { useMemo, useState } from 'react'
import { Button } from '../../ui'
import { seededShuffle } from '../shared/shuffle'
import type { PlayerViewProps } from '../types'
import styles from './Match.module.css'
import { MatchBoard } from './MatchBoard'
import type { MatchAnswer, MatchPublic } from './schema'
import { useDraft } from '../shared/useDraft'

/**
 * Handy: links antippen, dann rechts (oder umgekehrt) bzw. Karte auf die andere Seite ziehen.
 * Rechts erneut antippen löst die Verbindung.
 */
export function MatchPlayerView({
  data,
  shuffleSeed,
  disabled,
  onSubmit,
  initialAnswer,
  submitLabel,
  onDraft,
}: PlayerViewProps<MatchPublic, MatchAnswer>) {
  const [pairs, setPairs] = useState<Map<number, number>>(
    () =>
      new Map(
        (initialAnswer?.pairs ?? []).filter(
          ([l, r]) => l >= 0 && l < data.left.length && r >= 0 && r < data.right.length,
        ),
      ),
  )
  const [selected, setSelected] = useState<{ side: 'left' | 'right'; index: number } | null>(null)
  const order = useMemo(
    () =>
      seededShuffle(
        data.right.map((_, i) => i),
        shuffleSeed,
      ),
    [data.right, shuffleSeed],
  )

  function connect(l: number, r: number) {
    setPairs((old) => {
      const next = new Map([...old].filter(([a, b]) => a !== l && b !== r))
      next.set(l, r)
      return next
    })
    setSelected(null)
  }

  function onLeft(l: number) {
    if (selected?.side === 'right') return connect(l, selected.index)
    setSelected(
      selected?.side === 'left' && selected.index === l ? null : { side: 'left', index: l },
    )
  }

  function onRight(r: number) {
    if (selected?.side === 'left') return connect(selected.index, r)
    const pairedLeft = [...pairs].find(([, b]) => b === r)?.[0]
    if (pairedLeft !== undefined) {
      // Verbindung lösen
      setPairs((old) => new Map([...old].filter(([a]) => a !== pairedLeft)))
      setSelected(null)
      return
    }
    setSelected(
      selected?.side === 'right' && selected.index === r ? null : { side: 'right', index: r },
    )
  }

  useDraft<MatchAnswer>(
    pairs.size > 0 ? { pairs: [...pairs].sort((a, b) => a[0] - b[0]) } : null,
    onDraft,
  )
  return (
    <div>
      <p className={styles.hint}>
        Tippe links ein Element an, dann rechts das passende – oder halte eine Karte und ziehe sie
        auf die andere Seite. Tippst du rechts eine Verbindung an, wird sie gelöst.
      </p>
      <MatchBoard
        left={data.left}
        right={data.right}
        rightOrder={order}
        pairs={pairs}
        selected={selected}
        disabled={disabled}
        onLeft={onLeft}
        onRight={onRight}
        onConnect={connect}
      />
      <Button
        size="lg"
        block
        className={styles.submit}
        disabled={disabled || pairs.size === 0}
        onClick={() => onSubmit({ pairs: [...pairs].sort((a, b) => a[0] - b[0]) })}
      >
        {submitLabel ?? 'Abgeben'} ({pairs.size}/{data.left.length})
      </Button>
    </div>
  )
}
