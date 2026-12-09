import type { PlayerViewProps } from '../types'
import type { SlideAnswer, SlidePublic } from './schema'
import styles from './Slide.module.css'

/** Handy: kein Antwortteil – Titel und Hinweis auf den Beamer. */
export function SlidePlayerView({ data }: PlayerViewProps<SlidePublic, SlideAnswer>) {
  return (
    <div className={styles.player}>
      {data.title && <h2 className={styles.title}>{data.title}</h2>}
      <p className={styles.hint}>Schau zum Beamer – hier musst du nichts tun.</p>
    </div>
  )
}
