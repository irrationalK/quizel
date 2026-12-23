import { useLayoutEffect, useState, type CSSProperties } from 'react'
import styles from './Loading.module.css'

type Props = {
  /** nur für Screenreader */
  label?: string
  /** Umriss dessen, was gleich erscheint */
  shape?: 'page' | 'tiles' | 'rows' | 'field'
  count?: number
}

/** erst nach kurzer Zeit zeigen, damit bei schnellem Laden nichts aufblitzt */
const DELAY_MS = 180

/** Beginn des laufenden Ladens – folgt ein Platzhalter auf den anderen, blinkt nichts */
let loadingSince: number | null = null

/** Platzhalter beim Laden statt „Lade …“ */
export function Loading({ label = 'Lade …', shape = 'page', count }: Props) {
  const [{ since, delay }] = useState(() => {
    const now = performance.now()
    const since = loadingSince ?? now
    return { since, delay: Math.max(0, DELAY_MS - (now - since)) }
  })
  useLayoutEffect(() => {
    loadingSince = since
    return () => {
      loadingSince = null
    }
  }, [since])

  const blocks = count ?? { page: 2, tiles: 6, rows: 4, field: 1 }[shape]
  return (
    <div role="status" className={styles.loading} style={{ animationDelay: `${delay}ms` }}>
      <span className="visually-hidden">{label}</span>
      <div className={styles[shape]} aria-hidden="true">
        {Array.from({ length: blocks }, (_, i) => (
          <span key={i} className={styles.block} style={{ '--i': i } as CSSProperties} />
        ))}
      </div>
    </div>
  )
}
