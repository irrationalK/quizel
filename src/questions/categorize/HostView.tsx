import { ChoiceCounts } from '../shared/ChoiceCounts'
import { ContentView } from '../shared/ContentView'
import type { HostViewProps } from '../types'
import styles from './Categorize.module.css'
import type { CategorizePublic } from './schema'

/** Beamer: Elemente und Kategorien; im Status 'closed' je Element die Verteilung auf die Kategorien. */
export function CategorizeHostView({ data, distribution }: HostViewProps<CategorizePublic>) {
  if (distribution) {
    return (
      <ChoiceCounts
        beamer
        rows={data.items.map((i) => ({
          key: i.id,
          label: <ContentView content={i.content} />,
          chips: data.categories.map((c) => ({
            key: c.id,
            label: c.label,
            count: distribution.counts[`${i.id}:${c.id}`] ?? 0,
          })),
        }))}
      />
    )
  }
  return (
    <div className={styles.beamer}>
      <ul className={styles.pool}>
        {data.items.map((i) => (
          <li key={i.id} className={`${styles.item} ${styles.static}`}>
            <ContentView content={i.content} />
          </li>
        ))}
      </ul>
      <div
        className={styles.beamerBuckets}
        style={{ gridTemplateColumns: `repeat(${data.categories.length}, minmax(0, 1fr))` }}
      >
        {data.categories.map((c) => (
          <section key={c.id} className={styles.bucket}>
            <span className={`${styles.bucketButton} ${styles.bucketLabel}`}>{c.label}</span>
          </section>
        ))}
      </div>
    </div>
  )
}
