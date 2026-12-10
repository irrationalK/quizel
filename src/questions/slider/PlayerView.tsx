import { useDeferredValue, useState } from 'react'
import { Graph } from '../../math/Graph'
import { Button } from '../../ui'
import type { PlayerViewProps } from '../types'
import type { SliderAnswer, SliderPublic } from './schema'
import styles from './Slider.module.css'
import { formatValue, graphWithValue, snap, startValue } from './values'
import { useDraft } from '../shared/useDraft'

/** Handy: Regler mit −/+ für feine Schritte, optional Live-Graph zum eingestellten Wert. */
export function SliderPlayerView({
  data,
  disabled,
  onSubmit,
  initialAnswer,
  submitLabel,
  onDraft,
}: PlayerViewProps<SliderPublic, SliderAnswer>) {
  const { min, max, step } = data
  const [value, setValue] = useState(() =>
    initialAnswer ? snap(initialAnswer.value, min, max, step) : startValue(min, max, step),
  )
  // Graph folgt etwas verzögert, damit der Regler flüssig bleibt
  const graphValue = useDeferredValue(value)
  const set = (v: number) => setValue(snap(v, min, max, step))
  const name = data.liveGraph?.parameter ?? 'Wert'

  useDraft<SliderAnswer>({ value }, onDraft)
  return (
    <div className={styles.player}>
      {data.liveGraph && (
        <Graph spec={graphWithValue(data.liveGraph, graphValue)} className={styles.graph} />
      )}
      <p className={styles.value} aria-live="polite">
        {data.liveGraph ? `${name} = ` : ''}
        {formatValue(value, step)}
      </p>
      <div className={styles.row}>
        <Button
          tone="yellow-soft"
          aria-label="kleiner"
          disabled={disabled || value <= min}
          onClick={() => set(value - step)}
        >
          −
        </Button>
        <input
          type="range"
          className={styles.range}
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-label={name}
          aria-valuetext={formatValue(value, step)}
          onChange={(e) => set(Number(e.target.value))}
        />
        <Button
          tone="yellow-soft"
          aria-label="größer"
          disabled={disabled || value >= max}
          onClick={() => set(value + step)}
        >
          +
        </Button>
      </div>
      <div className={styles.ends} aria-hidden="true">
        <span>{formatValue(min, step)}</span>
        <span>{formatValue(max, step)}</span>
      </div>
      <Button size="lg" block disabled={disabled} onClick={() => onSubmit({ value })}>
        {submitLabel ?? 'Abgeben'}
      </Button>
    </div>
  )
}
