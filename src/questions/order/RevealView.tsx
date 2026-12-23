import { MathText } from '../../math/MathText'
import type { RevealViewProps } from '../types'
import { POS } from './check'
import { letterOf } from './letters'
import styles from './Order.module.css'
import type { OrderAnswer, OrderPublic } from './schema'

const percent = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 0 })

/**
 * Richtige Reihenfolge; je Position der Anteil, der das Element dort hatte.
 * Am Handy stattdessen je Platz ✓/✗ für die eigene Antwort.
 */
export function OrderRevealView({
  data,
  reveal,
  myAnswer,
  compact,
}: RevealViewProps<OrderPublic, OrderAnswer>) {
  const solution = Array.isArray(reveal.solution) ? (reveal.solution as string[]) : []
  const byId = new Map(data.items.map((it, i) => [it.id, { item: it, letter: letterOf(i) }]))
  const total = reveal.distribution.total || 0
  const mine = myAnswer?.order ?? null

  // Am Handy: eine Liste – richtige Reihenfolge, je Platz ✓/✗ für die eigene Antwort
  if (compact && mine) {
    return (
      <ol className={styles.list}>
        {solution.map((id, i) => {
          const entry = byId.get(id)
          if (!entry) return null
          const right = mine[i] === id
          const minePlaced = byId.get(mine[i] ?? '')
          return (
            <li
              key={id}
              className={[styles.item, styles.revealItem, right ? styles.right : styles.wrong].join(
                ' ',
              )}
            >
              <span className={styles.mark} aria-label={right ? 'richtig' : 'falsch'}>
                {right ? '✓' : '✗'}
              </span>
              <span className={styles.pos}>{i + 1}.</span>
              <span className={styles.text}>
                <span className={styles.letter} aria-hidden="true">
                  {entry.letter}
                </span>
                <MathText text={entry.item.text} />
                {!right && minePlaced && (
                  <span className={styles.yours}> – bei dir: {minePlaced.letter}</span>
                )}
              </span>
            </li>
          )
        })}
      </ol>
    )
  }

  return (
    <div className={styles.wrap}>
      <ol className={[styles.list, !compact && styles.hostList].filter(Boolean).join(' ')}>
        {solution.map((id, i) => {
          const entry = byId.get(id)
          if (!entry) return null
          const n = reveal.distribution.counts[`${POS}${i}:${id}`] ?? 0
          const share = total ? n / total : 0
          return (
            <li key={id} className={styles.revealRow}>
              <span className={styles.pos}>{i + 1}.</span>
              <span className={styles.text}>
                <span className={styles.letter} aria-hidden="true">
                  {entry.letter}
                </span>
                <MathText text={entry.item.text} />
              </span>
              <span className={styles.barTrack} aria-hidden="true">
                <span className={`${styles.bar} grow-x`} style={{ width: `${share * 100}%` }} />
              </span>
              <span className={styles.share}>
                {percent.format(share)}
                <span className="visually-hidden"> an dieser Stelle</span>
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
