import type { HostViewProps } from '../types'
import type { SlidePublic } from './schema'
import styles from './Slide.module.css'

/** Beamer: Titel der Folie (Inhalt und Medien zeigt die Fragenansicht). */
export function SlideHostView({ data }: HostViewProps<SlidePublic>) {
  return data.title ? <h2 className={styles.title}>{data.title}</h2> : null
}
