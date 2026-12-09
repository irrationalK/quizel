import { useMemo, useState } from 'react'
import { MathText } from '../../math/MathText'
import { AnswerTile, Button } from '../../ui'
import grid from '../shared/ChoiceGrid.module.css'
import { seededShuffle } from '../shared/shuffle'
import type { PlayerViewProps } from '../types'
import type { McAnswer, McPublic } from './schema'

export function McPlayerView({
  data,
  showPrompt,
  shuffleSeed,
  disabled,
  onSubmit,
}: PlayerViewProps<McPublic, McAnswer>) {
  const [selected, setSelected] = useState<string[]>([])
  // Farbe/Buchstabe bleiben an der Option, nur die Position wird gemischt
  const options = useMemo(
    () =>
      seededShuffle(
        data.options.map((o, index) => ({ ...o, index })),
        shuffleSeed,
      ),
    [data.options, shuffleSeed],
  )

  function choose(id: string) {
    if (disabled) return
    if (!data.multi) {
      setSelected([id])
      onSubmit({ selected: [id] })
      return
    }
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  }

  return (
    <div>
      {data.multi && <p className={grid.hint}>Mehrere Antworten möglich.</p>}
      <div className={[grid.grid, !showPrompt && grid.compact].filter(Boolean).join(' ')}>
        {options.map((o) => (
          <AnswerTile
            key={o.id}
            index={o.index}
            selected={selected.includes(o.id)}
            dimmed={disabled && !selected.includes(o.id)}
            disabled={disabled}
            onClick={() => choose(o.id)}
          >
            {showPrompt ? <MathText text={o.text} /> : null}
          </AnswerTile>
        ))}
      </div>
      {data.multi && (
        <Button
          tone="yellow"
          size="lg"
          block
          className={grid.submit}
          disabled={disabled || selected.length === 0}
          onClick={() => onSubmit({ selected })}
        >
          Abgeben
        </Button>
      )}
    </div>
  )
}
