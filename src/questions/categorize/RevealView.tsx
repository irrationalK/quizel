import { ChoiceCounts } from '../shared/ChoiceCounts'
import { ContentView } from '../shared/ContentView'
import type { RevealViewProps } from '../types'
import type { CategorizeAnswer, CategorizePublic } from './schema'

export function CategorizeRevealView({
  data,
  reveal,
  myAnswer,
  compact,
  solo,
}: RevealViewProps<CategorizePublic, CategorizeAnswer>) {
  const solution = (reveal.solution ?? {}) as Record<string, string>
  return (
    <ChoiceCounts
      reveal
      beamer={!compact}
      solo={solo}
      rows={data.items.map((i) => ({
        key: i.id,
        label: <ContentView content={i.content} />,
        chips: data.categories.map((c) => ({
          key: c.id,
          label: c.label,
          count: reveal.distribution.counts[`${i.id}:${c.id}`] ?? 0,
          correct: solution[i.id] === c.id,
          mine: myAnswer?.assignment[i.id] === c.id,
        })),
      }))}
    />
  )
}
