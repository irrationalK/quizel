import type { ReactNode } from 'react'

/** Bausteine der Tier-Piktogramme (Augen, Bäckchen, Mund …). */

const INK = 'var(--ink)'
const PAPER = 'var(--paper)'
const CHEEK = 'var(--red)'

export function Eyes({
  y,
  dx = 9,
  x = 32,
  r = 2.6,
}: {
  y: number
  dx?: number
  x?: number
  r?: number
}) {
  return (
    <g fill={INK} stroke="none">
      <circle cx={x - dx} cy={y} r={r} />
      <circle cx={x + dx} cy={y} r={r} />
      {/* Glanzpunkte */}
      <circle cx={x - dx + 0.9} cy={y - 0.9} r={0.8} fill={PAPER} />
      <circle cx={x + dx + 0.9} cy={y - 0.9} r={0.8} fill={PAPER} />
    </g>
  )
}

export function Cheeks({ y, dx = 14, x = 32 }: { y: number; dx?: number; x?: number }) {
  return (
    <g fill={CHEEK} stroke="none" opacity={0.6}>
      <ellipse cx={x - dx} cy={y} rx={3.4} ry={2.2} />
      <ellipse cx={x + dx} cy={y} rx={3.4} ry={2.2} />
    </g>
  )
}

export function Smile({ y, w = 3, x = 32 }: { y: number; w?: number; x?: number }) {
  return <path d={`M${x - w} ${y} Q${x} ${y + w * 0.9} ${x + w} ${y}`} fill="none" />
}

/** „w“-Mund unter einer Nase */
export function CatMouth({ y, x = 32 }: { y: number; x?: number }) {
  return (
    <path
      d={`M${x} ${y - 1.5} V${y} M${x - 4} ${y} Q${x - 2} ${y + 2.6} ${x} ${y} Q${x + 2} ${y + 2.6} ${x + 4} ${y}`}
      fill="none"
    />
  )
}

/** Kreisbögen für Mähne bzw. Wolle */
export function Scallops({
  cx,
  cy,
  r,
  bumps,
  size,
}: {
  cx: number
  cy: number
  r: number
  bumps: number
  size: number
}) {
  const items: ReactNode[] = []
  for (let i = 0; i < bumps; i++) {
    const a = (Math.PI * 2 * i) / bumps - Math.PI / 2
    items.push(<circle key={i} cx={cx + r * Math.cos(a)} cy={cy + r * Math.sin(a)} r={size} />)
  }
  return (
    <>
      {items}
      <circle cx={cx} cy={cy} r={r} stroke="none" />
    </>
  )
}
