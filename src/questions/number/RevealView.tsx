import { formatValue } from '../../core/parseNumber'
import { MathText } from '../../math/MathText'
import { Card } from '../../ui'
import { OptionBars } from '../shared/OptionBars'
import type { RevealViewProps } from '../types'
import { answerKey, checkValues } from './check'
import { keyLabel, keyToAnswer, OTHER_KEY, topAnswers } from './distribution'
import { MAX_BARS } from './HostView'
import styles from './Number.module.css'
import type { NumberAnswer, NumberPublic, NumberSolution } from './schema'

function isSolution(value: unknown): value is NumberSolution {
  return (
    typeof value === 'object' && value !== null && Array.isArray((value as NumberSolution).values)
  )
}

export function NumberRevealView({
  data,
  reveal,
  myAnswer,
  compact,
  solo,
}: RevealViewProps<NumberPublic, NumberAnswer>) {
  const solution = isSolution(reveal.solution) ? reveal.solution : null
  const mine = myAnswer ? answerKey(myAnswer, data.unordered) : null
  const top = topAnswers(reveal.distribution.counts, MAX_BARS)
  const rate = (key: string) => {
    if (!solution || key === OTHER_KEY) return 0
    const answer = keyToAnswer(key)
    return answer ? checkValues(solution, answer) : 0
  }

  return (
    <div className={styles.wrap}>
      {solution && (
        <Card tone="green-soft" padding="sm">
          <div
            className={[styles.solution, !compact && styles.solutionBeamer]
              .filter(Boolean)
              .join(' ')}
          >
            <span>Lösung:</span>
            {solution.values.length === 0 ? (
              <span>keine Lösung</span>
            ) : (
              data.fields.map((f, i) => (
                <span key={i}>
                  <MathText text={f.label} /> ={' '}
                  <span className={styles.solutionValue}>
                    {solution.values[i] !== undefined ? formatValue(solution.values[i]) : '–'}
                  </span>
                </span>
              ))
            )}
            {solution.unordered && solution.values.length > 1 && (
              <span className={styles.hints}>(Reihenfolge egal)</span>
            )}
          </div>
        </Card>
      )}
      {!solo && top.keys.length > 0 && (
        <OptionBars
          reveal
          options={top.keys.map((key) => {
            const c = rate(key)
            return {
              key,
              text: keyLabel(key),
              correct: c >= 1,
              partial: c > 0 && c < 1,
              mine: key === mine,
            }
          })}
          counts={top.counts}
          total={reveal.distribution.total}
        />
      )}
      {compact && mine && (solo || !top.keys.includes(mine)) && (
        <p className={styles.hints}>Deine Antwort: {keyLabel(mine)}</p>
      )}
    </div>
  )
}
