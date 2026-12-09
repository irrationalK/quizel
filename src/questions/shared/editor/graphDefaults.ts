import type { GraphSpec } from '../../../core/types'

/** Startwert, wenn im Editor ein Graph hinzugefügt wird */
export const DEFAULT_GRAPH: GraphSpec = {
  kind: 'graph',
  viewport: [-5, 5, -5, 5],
  functions: [{ term: 'x^2' }],
}
