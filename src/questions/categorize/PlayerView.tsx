import { useMemo, useState } from 'react'
import { Button } from '../../ui'
import { contentLabel } from '../shared/content'
import { ContentView } from '../shared/ContentView'
import { seededShuffle } from '../shared/shuffle'
import type { PlayerViewProps } from '../types'
import styles from './Categorize.module.css'
import type { CategorizeAnswer, CategorizePublic } from './schema'

/** Handy: Element antippen, dann Kategorie antippen. */
export function CategorizePlayerView({
  data,
  shuffleSeed,
  disabled,
  onSubmit,
}: PlayerViewProps<CategorizePublic, CategorizeAnswer>) {
  const [assignment, setAssignment] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const items = useMemo(() => seededShuffle(data.items, shuffleSeed), [data.items, shuffleSeed])
  const pool = items.filter((i) => !assignment[i.id])
  const done = Object.keys(assignment).length

  function put(categoryId: string | null) {
    if (!selected) return
    setAssignment((a) => {
      const next = { ...a }
      if (categoryId) next[selected] = categoryId
      else delete next[selected]
      return next
    })
    setSelected(null)
  }

  const itemButton = (i: (typeof items)[number]) => (
    <li key={i.id}>
      <button
        type="button"
        className={`${styles.item} ${selected === i.id ? styles.selected : ''}`}
        aria-pressed={selected === i.id}
        aria-label={contentLabel(i.content)}
        disabled={disabled}
        onClick={() => setSelected(selected === i.id ? null : i.id)}
      >
        <ContentView content={i.content} />
      </button>
    </li>
  )

  return (
    <div>
      <p className={styles.hint}>
        {selected
          ? 'Tippe jetzt auf die passende Kategorie.'
          : 'Tippe ein Element an, dann eine Kategorie.'}
      </p>
      {pool.length > 0 && <ul className={styles.pool}>{pool.map(itemButton)}</ul>}
      <div className={styles.buckets}>
        {data.categories.map((c) => {
          const inside = items.filter((i) => assignment[i.id] === c.id)
          return (
            <section key={c.id} className={styles.bucket}>
              <button
                type="button"
                className={`${styles.bucketButton} ${selected ? styles.target : ''}`}
                disabled={disabled || !selected}
                onClick={() => put(c.id)}
              >
                {c.label}
                <span>{inside.length}</span>
              </button>
              {inside.length > 0 ? (
                <ul className={styles.bucketItems}>{inside.map(itemButton)}</ul>
              ) : (
                <p className={styles.empty}>noch leer</p>
              )}
            </section>
          )
        })}
        {selected && assignment[selected] && (
          <Button tone="paper" onClick={() => put(null)} disabled={disabled}>
            Zurücklegen
          </Button>
        )}
      </div>
      <Button
        size="lg"
        block
        className={styles.submit}
        disabled={disabled || done === 0}
        onClick={() => onSubmit({ assignment })}
      >
        Abgeben ({done}/{data.items.length})
      </Button>
    </div>
  )
}
