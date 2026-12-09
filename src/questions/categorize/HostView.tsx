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
      <div className={styles.beamerBuckets}>
        {data.categories.map((c) => (
          <span key={c.id} className={styles.bucketButton}>
            {c.label}
          </span>
        ))}
      </div>
    </div>
  )
}
