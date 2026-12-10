import { useState } from 'react'
import { MathText } from '../../math/MathText'
import { Button } from '../../ui'
import type { PlayerViewProps } from '../types'
import styles from './Finderror.module.css'
import type { FinderrorAnswer, FinderrorPublic } from './schema'
import { useDraft } from '../shared/useDraft'

/** Handy: fehlerhafte Zeile antippen, dann abgeben (verhindert Vertippen bei langen Zeilen). */
export function FinderrorPlayerView({
  data,
  disabled,
  onSubmit,
  initialAnswer,
  submitLabel,
  onDraft,
}: PlayerViewProps<FinderrorPublic, FinderrorAnswer>) {
  const [line, setLine] = useState<number | null>(() =>
    initialAnswer && initialAnswer.line < data.lines.length ? initialAnswer.line : null,
  )

  useDraft<FinderrorAnswer>(line === null ? null : { line }, onDraft)
  return (
    <div>
      <p className={styles.hint}>Tippe die erste Zeile an, in der ein Fehler steckt.</p>
      <ol className={styles.lines}>
        {data.lines.map((text, i) => (
          <li key={i}>
            <button
              type="button"
              className={`${styles.line} ${line === i ? styles.selected : ''}`}
              aria-pressed={line === i}
              aria-label={`Zeile ${i + 1}`}
              disabled={disabled}
              onClick={() => setLine(i)}
            >
              <span className={styles.number} aria-hidden="true">
                {i + 1}
              </span>
              <MathText text={text} />
            </button>
          </li>
        ))}
      </ol>
      <Button
        size="lg"
        block
        className={styles.submit}
        disabled={disabled || line === null}
        onClick={() => line !== null && onSubmit({ line })}
      >
        {submitLabel ?? 'Abgeben'}
      </Button>
    </div>
  )
}
