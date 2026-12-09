import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Sticker } from '../../ui'
import styles from './Ranking.module.css'

export type RankingRow = {
  key: string
  rank: number
  score: number
  /** Stand vor der letzten Frage; fehlt = keine Animation für diese Zeile */
  previousRank?: number
  previousScore?: number
  label: ReactNode
  /** z. B. Teamfarbe als Hintergrund */
  background?: string
  /** Zusatz hinter den Punkten (z. B. ⌀) */
  unit?: ReactNode
}

/** Ablauf: 0 = alter Stand, 1 = Punkte zählen hoch, 2 = neue Reihenfolge */
type Stage = 0 | 1 | 2

const RANKING_TIMING = { countAt: 900, countMs: 1200, moveAt: 2400 }

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )
}

function useStage(animate: boolean): Stage {
  const [stage, setStage] = useState<Stage>(animate ? 0 : 2)
  useEffect(() => {
    if (!animate) return
    const t1 = setTimeout(() => setStage(1), RANKING_TIMING.countAt)
    const t2 = setTimeout(() => setStage(2), RANKING_TIMING.moveAt)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [animate])
  return stage
}

/** Zahl, die von `from` nach `to` hochzählt, sobald `run` wahr ist */
function CountUp({ from, to, run }: { from: number; to: number; run: boolean }) {
  const [value, setValue] = useState(from)
  useEffect(() => {
    if (!run || from === to) return
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / RANKING_TIMING.countMs)
      const eased = 1 - (1 - t) ** 3
      setValue(Math.round(from + (to - from) * eased))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [from, to, run])
  return <>{(run ? value : from).toLocaleString('de-DE')}</>
}

/**
 * Rangliste mit Animation: zuerst der Stand vor der Frage, dann zählen die Punkte hoch
 * (mit „+N“), danach rutschen die Zeilen auf ihre neuen Plätze.
 * `rows` ist nach dem neuen Stand sortiert; sichtbar sind höchstens `limit` Zeilen.
 */
export function AnimatedRanking({
  rows,
  limit = Infinity,
  label,
}: {
  rows: RankingRow[]
  limit?: number
  label: string
}) {
  const animate =
    !prefersReducedMotion() &&
    rows.some((r) => r.previousScore !== undefined && r.previousScore !== r.score)
  const stage = useStage(animate)

  // Positionen vorher: nach altem Stand, bei Gleichstand wie jetzt
  const before = rows
    .map((r, i) => ({ key: r.key, prev: r.previousScore ?? r.score, i }))
    .sort((a, b) => b.prev - a.prev || a.i - b.i)
  const posBefore = new Map(before.map((x, pos) => [x.key, pos]))
  const visible = Math.min(rows.length, limit)

  return (
    <ol
      className={styles.ranking}
      aria-label={label}
      style={{ ['--rows' as string]: visible } as CSSProperties}
    >
      {rows.map((r, i) => {
        const pos = stage < 2 ? (posBefore.get(r.key) ?? i) : i
        const rank = stage < 2 ? (r.previousRank ?? r.rank) : r.rank
        const gain = r.score - (r.previousScore ?? r.score)
        return (
          <li
            key={r.key}
            className={`${styles.row} ${rank === 1 ? styles.lead : ''} ${pos >= limit ? styles.hidden : ''}`}
            aria-hidden={pos >= limit || undefined}
            style={
              {
                ['--pos' as string]: pos,
                ...(r.background ? { background: r.background } : {}),
              } as CSSProperties
            }
          >
            <span className={styles.rank}>{rank}.</span>
            <span className={styles.name}>{r.label}</span>
            {animate && gain !== 0 && stage >= 1 && (
              <Sticker tone="blue" rotate={-3} className={styles.gain}>
                {gain > 0 ? '+' : '−'}
                {Math.abs(gain).toLocaleString('de-DE')}
              </Sticker>
            )}
            <span className={styles.score}>
              <CountUp
                from={animate ? (r.previousScore ?? r.score) : r.score}
                to={r.score}
                run={stage >= 1}
              />
              {r.unit}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
