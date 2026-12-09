import type { GraphSpec } from '../../core/types'
import { Graph } from '../../math/Graph'
import styles from './Styleguide.module.css'

const SAMPLE_GRAPH: GraphSpec = {
  kind: 'graph',
  viewport: [-3, 3, -2, 4],
  functions: [
    { term: 'x^4 - 2*x^2', label: 'f' },
    { term: '0.5*x + 1', label: 'g', color: 'blau' },
  ],
  points: [
    { x: -1, y: -1, label: 'T₁' },
    { x: 1, y: -1, label: 'T₂' },
  ],
}

export default function GraphSamples() {
  return (
    <div className={styles.grid2}>
      <Graph spec={SAMPLE_GRAPH} />
      <Graph spec={SAMPLE_GRAPH} variant="beamer" />
    </div>
  )
}
