import { ChoiceCounts } from '../shared/ChoiceCounts'
import { ContentView } from '../shared/ContentView'
import type { RevealViewProps } from '../types'
import { rightLetter } from './letters'
import { MatchBoard } from './MatchBoard'
import { MatchStrip } from './MatchStrip'
import type { MatchAnswer, MatchPublic } from './schema'

/**
 * Auflösung: am Handy die richtige Zuordnung als Linien, am Beamer die rechte Seite als Reihe;
 * darunter die Verteilung je linkem Element (richtiger Buchstabe grün).
 */
export function MatchRevealView({
  data,
  reveal,
  myAnswer,
  compact,
  solo,
}: RevealViewProps<MatchPublic, MatchAnswer>) {
  const solution = Array.isArray(reveal.solution) ? (reveal.solution as number[]) : []
  const mine = new Map(myAnswer?.pairs ?? [])
  return (
    <div style={{ display: 'grid', gap: 'var(--s4)' }}>
      {compact ? (
        <MatchBoard
          left={data.left}
          right={data.right}
          rightOrder={data.right.map((_, i) => i)}
          pairs={new Map(solution.map((r, l) => [l, r]))}
        />
      ) : (
        <MatchStrip items={data.right} markerFor={rightLetter} label="Rechts" />
      )}
      <ChoiceCounts
        beamer={!compact}
        solo={solo}
        reveal
        rows={data.left.map((c, l) => ({
          key: String(l),
          label: (
            <>
              <strong>{l + 1}.</strong> <ContentView content={c} />
            </>
          ),
          chips: data.right.map((_, r) => ({
            key: String(r),
            label: rightLetter(r),
            count: reveal.distribution.counts[`${l}-${r}`] ?? 0,
            correct: solution[l] === r,
            mine: mine.get(l) === r,
          })),
        }))}
      />
    </div>
  )
}
