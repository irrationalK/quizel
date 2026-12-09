import { animalInfo, isAnimalKey } from '../../core/animals'
import { DRAWINGS } from './drawings'

type AnimalProps = {
  /** Tier-Schlüssel, z. B. 'fox'; unbekannte Schlüssel zeichnen nichts */
  kind: string | null | undefined
  /** CSS-Farbe; Standard ist die Farbe des Tiers */
  color?: string
  /** Kantenlänge in px (Standard 48) */
  size?: number | string
  /** Zugänglicher Name; ohne Titel ist das Bild dekorativ */
  title?: string
  className?: string
}

/** Tier-Piktogramm für Teams und Avatare (CLAUDE.md 5.4). */
export function Animal({ kind, color, size = 48, title, className }: AnimalProps) {
  if (!isAnimalKey(kind)) return null
  const fill = color ?? `var(--${animalInfo(kind)?.color ?? 'sand'})`
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      data-animal={kind}
    >
      <g
        fill={fill}
        stroke="var(--ink)"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {DRAWINGS[kind]()}
      </g>
    </svg>
  )
}
