import type { HostViewProps } from '../types'
import { Histogram } from './Histogram'
import type { SliderPublic } from './schema'
import styles from './Slider.module.css'
import { formatValue } from './values'

/** Beamer: Bereich des Reglers; im Status 'closed' das Histogramm der Werte (ohne Lösung). */
export function SliderHostView({ data, distribution }: HostViewProps<SliderPublic>) {
  if (distribution) {
    return <Histogram distribution={distribution} min={data.min} max={data.max} step={data.step} />
  }
  return (
    <div className={styles.scale}>
      <p style={{ margin: 0 }}>
        Stelle {data.liveGraph ? <strong>{data.liveGraph.parameter}</strong> : 'den Wert'} am Handy
        ein.
      </p>
      <div className={styles.scaleBar}>
        <span>{formatValue(data.min, data.step)}</span>
        <span>{formatValue(data.max, data.step)}</span>
      </div>
    </div>
  )
}
