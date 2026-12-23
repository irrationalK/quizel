import { OptionBars } from '../shared/OptionBars'
import type { RevealViewProps } from '../types'
import type { PollAnswer, PollPublic } from './schema'

/** Ergebnis der Umfrage: nur die Verteilung, keine Lösung. */
export function PollRevealView({
  data,
  reveal,
  myAnswer,
  solo,
}: RevealViewProps<PollPublic, PollAnswer>) {
  const mine = new Set(myAnswer?.selected ?? [])
  return (
    <OptionBars
      solo={solo}
      options={data.options.map((o, index) => ({
        key: o.id,
        index,
        text: o.text,
        mine: mine.has(o.id),
      }))}
      counts={reveal.distribution.counts}
      total={reveal.distribution.total}
    />
  )
}
