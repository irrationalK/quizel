import { OptionBars } from '../shared/OptionBars'
import type { RevealViewProps } from '../types'
import type { FinderrorAnswer, FinderrorPublic } from './schema'

export function FinderrorRevealView({
  data,
  reveal,
  myAnswer,
}: RevealViewProps<FinderrorPublic, FinderrorAnswer>) {
  const errorLine = typeof reveal.solution === 'number' ? reveal.solution : -1
  return (
    <OptionBars
      reveal
      options={data.lines.map((text, i) => ({
        key: String(i),
        marker: String(i + 1),
        text,
        correct: i === errorLine,
        correctLabel: 'hier ist der Fehler',
        mine: myAnswer?.line === i,
      }))}
      counts={reveal.distribution.counts}
      total={reveal.distribution.total}
    />
  )
}
