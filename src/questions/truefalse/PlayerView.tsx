import { useState } from 'react'
import { AnswerTile } from '../../ui'
import grid from '../shared/ChoiceGrid.module.css'
import type { PlayerViewProps } from '../types'
import { TRUEFALSE_OPTIONS } from './options'
import type { TruefalseAnswer, TruefalsePublic } from './schema'

export function TruefalsePlayerView({
  disabled,
  onSubmit,
}: PlayerViewProps<TruefalsePublic, TruefalseAnswer>) {
  const [chosen, setChosen] = useState<boolean | null>(null)
  return (
    <div className={[grid.grid, grid.compact].join(' ')}>
      {TRUEFALSE_OPTIONS.map((o) => (
        <AnswerTile
          key={o.key}
          index={o.index}
          selected={chosen === o.value}
          dimmed={disabled && chosen !== o.value}
          disabled={disabled}
          onClick={() => {
            setChosen(o.value)
            onSubmit({ value: o.value })
          }}
        >
          {o.text}
        </AnswerTile>
      ))}
    </div>
  )
}
