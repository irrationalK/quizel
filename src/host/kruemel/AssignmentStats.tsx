import page from '../../app/Page.module.css'
import type { KruemelQuestionStats, KruemelStats } from '../../core/kruemel'
import { levelFor, type Level } from '../../core/results'
import { MathText } from '../../math/MathText'
import { getModule } from '../../questions/registry'
import { Card, ResultBadge, Sticker, type ResultKind } from '../../ui'
import results from '../results/Results.module.css'

const percent = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 0 })

const LEVEL: Record<Level, { kind: ResultKind; label: string }> = {
  good: { kind: 'correct', label: 'sicher' },
  medium: { kind: 'partial', label: 'teilweise' },
  low: { kind: 'wrong', label: 'Förderbedarf' },
}

/** Diagnose nach Themen (bester Versuch je Kind), KRUEMEL.md 8 */
export function TagCard({ stats }: { stats: KruemelStats }) {
  if (stats.tags.length === 0) return null
  return (
    <Card className={page.stack}>
      <div className={results.cardHead}>
        <h2>Diagnose nach Themen</h2>
        {stats.share !== null && (
          <Sticker tone="yellow" rotate={2}>
            gesamt {percent.format(stats.share)} richtig
          </Sticker>
        )}
      </div>
      <ul className={results.tags}>
        {stats.tags.map((t) => (
          <li key={t.tag} data-level={t.level}>
            <span className={results.tagName}>
              {t.tag}
              <span className={results.small}>
                {t.questions} {t.questions === 1 ? 'Frage' : 'Fragen'}
              </span>
            </span>
            <span className={results.bar} aria-hidden="true">
              <span
                className="grow-x"
                style={{ width: `${Math.round(t.share * 100)}%` }}
                data-level={t.level}
              />
            </span>
            <span className={results.tagShare}>{percent.format(t.share)}</span>
            <ResultBadge kind={LEVEL[t.level].kind} label={LEVEL[t.level].label} />
          </li>
        ))}
      </ul>
      <p className={results.small}>
        Anteil richtig im Kurs nach dem besseren von zwei Versuchen (Teilpunkte anteilig, nicht
        bearbeitet zählt als falsch): ab 75 % sicher, ab 50 % teilweise, darunter Förderbedarf.
      </p>
    </Card>
  )
}

/** Eine Frage: 1. Versuch und gesamt, häufigster Fehler, aufklappbar Verteilung und Lösung */
export function QuestionCard({ stats: s }: { stats: KruemelQuestionStats }) {
  const mod = getModule(s.question.type)
  const q = s.publicQuestion
  return (
    <Card className={results.question}>
      <div className={results.cardHead}>
        <h3>
          Frage {s.index + 1} <span className={results.small}>· {s.typeLabel}</span>
        </h3>
        {s.bestShare !== null && (
          <span className={results.share} data-level={levelFor(s.bestShare)}>
            {percent.format(s.bestShare)} richtig
          </span>
        )}
      </div>
      <MathText block text={s.question.prompt} />
      <p className={results.small}>
        {s.answered} von {s.participants} haben sie bearbeitet
        {s.firstShare !== null &&
          ` · 1. Versuch ${percent.format(s.firstShare)} · gesamt ${percent.format(s.bestShare ?? 0)}`}
        {s.scored &&
          s.secondTries > 0 &&
          ` · ${s.secondTries}× zweiter Versuch, davon ${s.improved} dann richtig`}
        {s.question.tags?.length ? ` · Themen: ${s.question.tags.join(', ')}` : ''}
      </p>
      {s.topMistake && (
        <div className={results.mistake}>
          <strong>Häufigster Fehler ({s.topMistake.count}×):</strong>{' '}
          <MathText text={s.topMistake.text} />
        </div>
      )}
      {mod && s.answered > 0 && (
        <details className={results.details}>
          <summary>{s.scored ? 'Verteilung und Lösung' : 'Verteilung'}</summary>
          <div className={results.reveal}>
            {s.reveal.round1 ? (
              <div className={results.revealRounds}>
                <section>
                  <h4>1. Versuch</h4>
                  <mod.RevealView
                    question={q}
                    data={q.data}
                    reveal={{
                      ...s.reveal,
                      distribution: s.reveal.round1.distribution,
                      correctShare: s.reveal.round1.correctShare,
                    }}
                    compact
                  />
                </section>
                <section>
                  <h4>Endstand</h4>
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
