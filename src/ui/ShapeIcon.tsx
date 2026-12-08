import type { AnswerShape } from './answerStyles'

const PATHS: Record<AnswerShape, string> = {
  triangle: 'M12 3.5 21 19.5H3Z',
  diamond: 'M12 2.5 21.5 12 12 21.5 2.5 12Z',
  circle: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18Z',
  square: 'M4 4h16v16H4Z',
  star: 'M12 2.8l2.75 5.9 6.45.75-4.78 4.4 1.3 6.37L12 17l-5.72 3.22 1.3-6.37L2.8 9.45l6.45-.75Z',
  hexagon: 'M7 3.3h10l5 8.7-5 8.7H7L2 12Z',
}

type ShapeIconProps = { shape: AnswerShape; size?: number | string; className?: string }

/** Form-Symbol der Antwortoptionen (Füllung Papier, Kontur Tinte). */
export function ShapeIcon({ shape, size = 24, className }: ShapeIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d={PATHS[shape]}
        fill="var(--paper)"
        stroke="var(--ink)"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
    </svg>
  )
}
