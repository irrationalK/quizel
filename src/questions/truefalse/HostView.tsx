import { AnswerTile } from '../../ui'
import grid from '../shared/ChoiceGrid.module.css'
import { OptionBars } from '../shared/OptionBars'
import type { HostViewProps } from '../types'
import { TRUEFALSE_OPTIONS } from './options'
import type { TruefalsePublic } from './schema'

export function TruefalseHostView({ distribution }: HostViewProps<TruefalsePublic>) {
  if (distribution) {
    return (
      <OptionBars
        options={TRUEFALSE_OPTIONS}
        counts={distribution.counts}
        total={distribution.total}
      />
    )
  }
  return (
    <div className={[grid.grid, grid.compact].join(' ')}>
      {TRUEFALSE_OPTIONS.map((o) => (
        <AnswerTile key={o.key} index={o.index} tabIndex={-1} aria-disabled>
          {o.text}
        </AnswerTile>
      ))}
    </div>
  )
}
