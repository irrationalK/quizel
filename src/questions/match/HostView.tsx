import { ChoiceCounts } from '../shared/ChoiceCounts'
import { ContentView } from '../shared/ContentView'
import type { HostViewProps } from '../types'
import { rightLetter } from './letters'
import { MatchOverview, MatchStrip } from './MatchStrip'
import type { MatchPublic } from './schema'

/**
 * Beamer: beide Seiten als Reihen (1, 2 … und A, B …), damit alles auf 16:9 passt.
 * Im Status 'closed' je linkem Element, wie oft welcher Buchstabe gewählt wurde.
 */
export function MatchHostView({ data, distribution }: HostViewProps<MatchPublic>) {
  if (!distribution) return <MatchOverview left={data.left} right={data.right} />
  return (
    <div style={{ display: 'grid', gap: 'var(--s4)' }}>
      <MatchStrip items={data.right} markerFor={rightLetter} label="Rechts" />
      <ChoiceCounts
        beamer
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
            count: distribution.counts[`${l}-${r}`] ?? 0,
          })),
        }))}
      />
    </div>
  )
}
