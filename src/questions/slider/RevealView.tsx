import { Graph } from '../../math/Graph'
import type { RevealViewProps } from '../types'
import { Histogram } from './Histogram'
import type { SliderAnswer, SliderPublic, SliderSolution } from './schema'
import styles from './Slider.module.css'
import { formatValue, graphWithValue } from './values'

export function SliderRevealView({
  data,
  reveal,
  myAnswer,
  compact,
  solo,
}: RevealViewProps<SliderPublic, SliderAnswer>) {
  const solution = reveal.solution as SliderSolution
  const name = data.liveGraph?.parameter
  const text = (
    <p className={`${styles.solution} ${compact ? '' : styles.solutionBeamer}`}>
      Lösung: {name ? `${name} = ` : ''}
      {formatValue(solution.value, data.step)}
      {solution.tolerance > 0 && ` (± ${formatValue(solution.tolerance, data.step)})`}
      {myAnswer && ` · du: ${formatValue(myAnswer.value, data.step)}`}
    </p>
  )
  const histogram = !solo && (
    <Histogram
      distribution={reveal.distribution}
      min={data.min}
      max={data.max}
      step={data.step}
      solution={solution}
      compact={compact}
    />
  )
  if (compact || !data.liveGraph) {
    return (
      <div className={styles.player}>
        {text}
        {data.liveGraph && (
          <Graph spec={graphWithValue(data.liveGraph, solution.value)} className={styles.graph} />
        )}
        {histogram}
      </div>
    )
  }
  // Beamer: Graph zur Lösung links (Höhe begrenzt), Verteilung rechts
  return (
    <div className={styles.player}>
      {text}
      <div className={styles.beamerReveal}>
        <Graph
          spec={graphWithValue(data.liveGraph, solution.value)}
          variant="beamer"
          className={styles.beamerGraph}
        />
        {histogram}
      </div>
    </div>
  )
}
