import { OptionBars } from '../shared/OptionBars'
import type { RevealViewProps } from '../types'
import { TRUEFALSE_OPTIONS } from './options'
import type { TruefalseAnswer, TruefalsePublic } from './schema'

export function TruefalseRevealView({
  reveal,
  myAnswer,
  solo,
}: RevealViewProps<TruefalsePublic, TruefalseAnswer>) {
  return (
    <OptionBars
      solo={solo}
      reveal
      options={TRUEFALSE_OPTIONS.map((o) => ({
        ...o,
        correct: reveal.solution === o.value,
        mine: myAnswer?.value === o.value,
      }))}
      counts={reveal.distribution.counts}
      total={reveal.distribution.total}
    />
  )
}
