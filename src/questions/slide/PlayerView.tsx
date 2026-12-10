import type { PlayerViewProps } from '../types'
import type { SlideAnswer, SlidePublic } from './schema'
import styles from './Slide.module.css'

/**
 * Handy: kein Antwortteil – Titel und Hinweis auf den Beamer. Der Titel steht über dem
 * Folientext (`order` im Raster der Spielansicht), der Hinweis darunter.
 */
export function SlidePlayerView({ data }: PlayerViewProps<SlidePublic, SlideAnswer>) {
  return (
    <>
      {data.title && <h2 className={`${styles.title} ${styles.playerTitle}`}>{data.title}</h2>}
      <div className={styles.player}>
        <p className={styles.hint}>Schau zum Beamer – hier musst du nichts tun.</p>
      </div>
    </>
  )
}
