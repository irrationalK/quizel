import { OptionBars } from '../shared/OptionBars'
import type { RevealViewProps } from '../types'
import type { McAnswer, McPublic } from './schema'

export function McRevealView({
  data,
  reveal,
  myAnswer,
  solo,
}: RevealViewProps<McPublic, McAnswer>) {
  const correct = new Set(Array.isArray(reveal.solution) ? (reveal.solution as string[]) : [])
  const mine = new Set(myAnswer?.selected ?? [])
  return (
    <OptionBars
      solo={solo}
      reveal
      options={data.options.map((o, index) => ({
        key: o.id,
        index,
        text: o.text,
        correct: correct.has(o.id),
        mine: mine.has(o.id),
      }))}
      counts={reveal.distribution.counts}
      total={reveal.distribution.total}
    />
  )
}
