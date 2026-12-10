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

const GEOMETRY: GraphSpec = {
  kind: 'graph',
  viewport: [0, 8, 0, 6],
  axes: false,
  functions: [],
  polygons: [
    {
      points: [
        [1, 1],
        [6, 1],
        [6, 4],
        [1, 4],
      ],
      fill: true,
      color: 'blau',
      label: 'R',
    },
  ],
  segments: [
    { from: [1, 1], to: [6, 4], color: 'rot' },
    { from: [7, 1], to: [7, 5], dashed: true, label: 'h' },
  ],
}

export default function GraphSamples() {
  return (
    <div className={styles.grid2}>
      <Graph spec={SAMPLE_GRAPH} />
      <Graph spec={SAMPLE_GRAPH} variant="beamer" />
      <Graph spec={GEOMETRY} />
    </div>
  )
}
