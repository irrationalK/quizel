import { useMemo, useState } from 'react'
import { MathText } from '../../math/MathText'
import { AnswerTile, Button } from '../../ui'
import grid from '../shared/ChoiceGrid.module.css'
import { seededShuffle } from '../shared/shuffle'
import type { PlayerViewProps } from '../types'
import type { PollAnswer, PollPublic } from './schema'
import { useDraft } from '../shared/useDraft'

export function PollPlayerView({
  data,
  showPrompt,
  shuffleSeed,
  disabled,
  onSubmit,
  onDraft,
}: PlayerViewProps<PollPublic, PollAnswer>) {
  const [selected, setSelected] = useState<string[]>([])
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

  useDraft<PollAnswer>(selected.length > 0 ? { selected } : null, onDraft)
  return (
    <div>
      <p className={grid.hint}>
        Umfrage – es gibt kein Richtig oder Falsch.
        {data.multi ? ' Mehrere Antworten möglich.' : ''}
      </p>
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
