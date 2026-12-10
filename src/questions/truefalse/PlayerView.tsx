import { useState } from 'react'
import { AnswerTile, Button } from '../../ui'
import grid from '../shared/ChoiceGrid.module.css'
import type { PlayerViewProps } from '../types'
import { TRUEFALSE_OPTIONS } from './options'
import type { TruefalseAnswer, TruefalsePublic } from './schema'
import { useDraft } from '../shared/useDraft'

export function TruefalsePlayerView({
  disabled,
  onSubmit,
  initialAnswer,
  team,
  submitLabel,
  onDraft,
}: PlayerViewProps<TruefalsePublic, TruefalseAnswer>) {
  // Teamrunde: eigene Wahl aus Runde 1 vorausgewählt, Abgabe mit „Bestätigen“
  const [chosen, setChosen] = useState<boolean | null>(initialAnswer?.value ?? null)
  const confirm = submitLabel !== undefined

  useDraft<TruefalseAnswer>(chosen === null ? null : { value: chosen }, onDraft)
  return (
    <div>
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
              if (!confirm) onSubmit({ value: o.value })
            }}
            teamCount={team?.counts ? (team.counts[String(o.value)] ?? 0) : null}
          >
            {o.text}
          </AnswerTile>
        ))}
      </div>
      {confirm && (
        <Button
          size="lg"
          block
          className={grid.submit}
          disabled={disabled || chosen === null}
          onClick={() => chosen !== null && onSubmit({ value: chosen })}
        >
          {submitLabel}
        </Button>
      )}
    </div>
  )
}
