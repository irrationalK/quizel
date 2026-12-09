import type { Content } from '../../core/types'
import { Graph } from '../../math/Graph'
import type { GraphVariant } from '../../math/graphBoard'
import { MathText } from '../../math/MathText'
import styles from './ContentView.module.css'

/** Text (mit KaTeX) und/oder kleiner Graph */
export function ContentView({
  content,
  variant = 'device',
}: {
  content: Content
  variant?: GraphVariant
}) {
  return (
    <span className={styles.content}>
      {content.graph && <Graph spec={content.graph} variant={variant} className={styles.graph} />}
      {content.text && <MathText text={content.text} />}
    </span>
  )
}
