export type SymbolKind = 'check' | 'cross'

const PATHS: Record<SymbolKind, string> = {
  check: 'M5 12.5 10 17.5 19 7',
  cross: 'M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5',
}

type SymbolIconProps = { kind: SymbolKind; className?: string }

/**
 * ✓ / ✗ als Strichzeichnung: sitzt (anders als ein Schriftzeichen) unabhängig von der
 * Schrift genau in der Mitte von Kreisen und Kästchen. Größe = 1em.
 */
export function SymbolIcon({ kind, className }: SymbolIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      className={className}
      aria-hidden="true"
      focusable="false"
      style={{ display: 'block' }}
    >
      <path
        d={PATHS[kind]}
        fill="none"
        stroke="currentColor"
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
