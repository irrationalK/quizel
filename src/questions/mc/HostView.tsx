import { MathText } from '../../math/MathText'
import { AnswerTile } from '../../ui'
import grid from '../shared/ChoiceGrid.module.css'
import { OptionBars } from '../shared/OptionBars'
import type { HostViewProps } from '../types'
import type { McPublic } from './schema'

/** Beamer: Antwortflächen; im Status 'closed' die Verteilung ohne Lösung. */
export function McHostView({ data, distribution }: HostViewProps<McPublic>) {
  if (distribution) {
    return (
      <OptionBars
        options={data.options.map((o, index) => ({ key: o.id, index, text: o.text }))}
        counts={distribution.counts}
        total={distribution.total}
      />
    )
  }
  return (
    <div className={grid.grid}>
      {data.options.map((o, index) => (
        <AnswerTile key={o.id} index={index} tabIndex={-1} aria-disabled>
          <MathText text={o.text} />
        </AnswerTile>
      ))}
    </div>
  )
}
