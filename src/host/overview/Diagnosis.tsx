import page from '../../app/Page.module.css'
import type { Level, TagStats } from '../../core/results'
import { Card, ResultBadge, Sticker, type ResultKind } from '../../ui'
import styles from './Overview.module.css'

const percent = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 0 })

const LEVEL: Record<Level, { kind: ResultKind; label: string }> = {
  good: { kind: 'correct', label: 'sicher' },
  medium: { kind: 'partial', label: 'teilweise' },
  low: { kind: 'wrong', label: 'Förderbedarf' },
}

/** Diagnose nach Themen mit Ampel (CLAUDE.md 9, KRUEMEL.md 8) */
export function Diagnosis({
  title = 'Diagnose nach Themen',
  tags,
  share,
  basis,
}: {
  title?: string
  tags: readonly TagStats[]
  /** Anteil richtig insgesamt */
  share: number | null
  /** Wie gezählt wird, z. B. „nach dem besseren von zwei Versuchen“ */
  basis: string
}) {
  if (tags.length === 0) return null
  return (
    <Card className={page.stack}>
      <div className={styles.cardHead}>
        <h2>{title}</h2>
        {share !== null && (
          <Sticker tone="yellow" rotate={2}>
            gesamt {percent.format(share)} richtig
          </Sticker>
        )}
      </div>
      <ul className={styles.tags}>
        {tags.map((t) => (
          <li key={t.tag} data-level={t.level}>
            <span className={styles.tagName}>
              {t.tag}
              <span className={styles.small}>
                {t.questions} {t.questions === 1 ? 'Frage' : 'Fragen'}
              </span>
            </span>
            <span className={styles.bar} aria-hidden="true">
              <span
                className="grow-x"
                style={{ width: `${Math.round(t.share * 100)}%` }}
                data-level={t.level}
              />
            </span>
            <span className={styles.tagShare}>{percent.format(t.share)}</span>
            <ResultBadge kind={LEVEL[t.level].kind} label={LEVEL[t.level].label} />
          </li>
        ))}
      </ul>
      <p className={styles.small}>
        Anteil richtig im Kurs{basis}: ab 75 % sicher, ab 50 % teilweise, darunter Förderbedarf.
      </p>
    </Card>
  )
}
