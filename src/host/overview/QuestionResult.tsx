import type { ReactNode } from 'react'
import { levelFor } from '../../core/results'
import type { BaseQuestion, PublicQuestion, RevealInfo } from '../../core/types'
import { MathText } from '../../math/MathText'
import { getModule } from '../../questions/registry'
import { Card } from '../../ui'
import styles from './Overview.module.css'

const percent = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 0 })

type Stats = {
  index: number
  question: BaseQuestion
  typeLabel: string
  publicQuestion: PublicQuestion
  scored: boolean
  topMistake: { text: string; count: number } | null
  reveal: RevealInfo
}

/** Eine Frage in der Auswertung: Anteil richtig, Zahlen, häufigster Fehler, Verteilung zum Aufklappen */
export function QuestionResult({
  stats: s,
  share,
  sharePrefix = '',
  compare,
  rounds,
  roundsNote = '',
  facts,
  children,
  showDistribution = true,
}: {
  stats: Stats
  share: number | null
  sharePrefix?: string
  /** unter der Überschrift, z. B. „Runde 1 … → Runde 2 …“ */
  compare?: ReactNode
  /** Überschriften, wenn die Auflösung zwei Stände vergleicht */
  rounds: [string, string]
  roundsNote?: string
  /** eine Zeile Zahlen, z. B. „20 von 24 haben geantwortet“ */
  facts: string
  /** weitere Hinweise vor dem häufigsten Fehler */
  children?: ReactNode
  showDistribution?: boolean
}) {
  const mod = getModule(s.question.type)
  const q = s.publicQuestion
  const { round1 } = s.reveal
  return (
    <Card className={styles.question}>
      <div className={styles.cardHead}>
        <h3>
          Frage {s.index + 1} <span className={styles.small}>· {s.typeLabel}</span>
        </h3>
        {share !== null && (
          <span className={styles.share} data-level={levelFor(share)}>
            {sharePrefix}
            {percent.format(share)} richtig
          </span>
        )}
      </div>
      {compare}
      <MathText block text={s.question.prompt} />
      <p className={styles.small}>
        {facts}
        {s.question.tags?.length ? ` · Themen: ${s.question.tags.join(', ')}` : ''}
      </p>
      {children}
      {s.topMistake && (
        <div className={styles.mistake}>
          <strong>Häufigster Fehler ({s.topMistake.count}×):</strong>{' '}
          <MathText text={s.topMistake.text} />
        </div>
      )}
      {mod && showDistribution && (
        <details className={styles.details}>
          <summary>
            {s.scored ? 'Verteilung und Lösung' : 'Verteilung'}
            {round1 ? roundsNote : ''}
          </summary>
          <div className={styles.reveal}>
            {round1 ? (
              <div className={styles.revealRounds}>
                <section>
                  <h4>{rounds[0]}</h4>
                  <mod.RevealView
                    question={q}
                    data={q.data}
                    reveal={{
                      ...s.reveal,
                      distribution: round1.distribution,
                      correctShare: round1.correctShare,
                    }}
                    compact
                  />
                </section>
                <section>
                  <h4>{rounds[1]}</h4>
                  <mod.RevealView question={q} data={q.data} reveal={s.reveal} compact />
                </section>
              </div>
            ) : (
              <mod.RevealView question={q} data={q.data} reveal={s.reveal} />
            )}
          </div>
        </details>
      )}
    </Card>
  )
}
