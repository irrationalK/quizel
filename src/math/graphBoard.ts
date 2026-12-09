import type { GraphSpec } from '../core/types'
import { compileTerm } from './terms'

/** Minimaler Ausschnitt der JSXGraph-API, den die App nutzt. */
export type JxgBoard = {
  create: (type: string, parents: unknown[], attributes?: Record<string, unknown>) => unknown
  resizeContainer: (width: number, height: number, dontSet?: boolean) => void
  setBoundingBox: (box: [number, number, number, number], keepAspectRatio?: boolean) => unknown
  on: (event: string, handler: (...args: never[]) => void) => void
  getUsrCoordsOfMouse: (event: unknown) => [number, number]
  update: () => void
}
export type Jxg = {
  JSXGraph: {
    initBoard: (element: string, attributes: Record<string, unknown>) => JxgBoard
    freeBoard: (board: JxgBoard) => void
  }
}

export type GraphVariant = 'device' | 'beamer'

const PLOT_COLORS = ['--plot-1', '--plot-2', '--plot-3', '--plot-4', '--plot-5', '--plot-6']
const NAMED_COLORS: Record<string, string> = {
  ink: '--ink',
  black: '--ink',
  schwarz: '--ink',
  blue: '--plot-2',
  blau: '--plot-2',
  red: '--plot-3',
  rot: '--plot-3',
  green: '--plot-4',
  grün: '--plot-4',
  yellow: '--plot-5',
  gelb: '--plot-5',
  purple: '--plot-6',
  lila: '--plot-6',
}

function cssVar(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return value || fallback
}

/** Linienfarbe einer Funktion: benannte Farbe, Hex-Farbe oder Standardreihe */
export function functionColor(color: string | undefined, index: number): string {
  const named = color ? NAMED_COLORS[color.trim().toLowerCase()] : undefined
  if (named) return cssVar(named, '#1f1f1f')
  if (color && /^#[0-9a-f]{3,8}$/i.test(color.trim())) return color.trim()
  return cssVar(PLOT_COLORS[index % PLOT_COLORS.length], '#1f1f1f')
}

/** Seitenverhältnis aus dem Ausschnitt, begrenzt, damit der Graph weder winzig noch riesig wird */
export function graphAspect(viewport: GraphSpec['viewport']): number {
  const [x0, x1, y0, y1] = viewport
  const ratio = (x1 - x0) / (y1 - y0)
  if (!Number.isFinite(ratio) || ratio <= 0) return 4 / 3
  return Math.min(1.8, Math.max(0.8, ratio))
}

/** Kurzbeschreibung für Screenreader */
export function describeGraph(spec: GraphSpec): string {
  const fns = spec.functions.map((f) => (f.label ? `${f.label}: ${f.term}` : `y = ${f.term}`))
  const pts = (spec.points ?? []).map((p) => `${p.label ?? 'Punkt'} (${p.x} | ${p.y})`)
  const parts = ['Koordinatensystem', ...fns, ...pts]
  return parts.join(', ')
}

/** Abstand der Achseneinteilung: 1, 2 oder 5 mal eine Zehnerpotenz, höchstens `maxTicks` Striche */
export function tickStep(range: number, maxTicks: number): number {
  if (!(range > 0)) return 1
  const raw = range / maxTicks
  const power = 10 ** Math.floor(Math.log10(raw))
  for (const f of [1, 2, 5, 10]) if (f * power >= raw) return f * power
  return 10 * power
}

/** Achsenbeschriftung auf Deutsch: Komma und echtes Minuszeichen */
export function formatTick(value: number): string {
  const rounded = Math.round(value * 1e6) / 1e6
  return String(Math.abs(rounded))
    .replace('.', ',')
    .replace(/^/, rounded < 0 ? '−' : '')
}

let jxgPromise: Promise<Jxg> | null = null
export function loadJxg(): Promise<Jxg> {
  jxgPromise ??= import('jsxgraph').then((m) => ((m as { default?: unknown }).default ?? m) as Jxg)
  return jxgPromise
}

/** Zeichnet Achsen, Gitter, Funktionen und Punkte einer GraphSpec auf ein Board. */
export function drawGraph(board: JxgBoard, spec: GraphSpec, variant: GraphVariant): void {
  const beamer = variant === 'beamer'
  const ink = cssVar('--ink', '#1f1f1f')
  const grid = cssVar('--plot-grid', '#d3c9b5')
  const fontSize = beamer ? 20 : 13
  const showGrid = spec.grid ?? true
  const tickStyle = (step: number, coord: 1 | 2) => ({
    strokeColor: showGrid ? grid : ink,
    majorHeight: showGrid ? -1 : 8,
    minorTicks: 0,
    insertTicks: false,
    ticksDistance: step,
    drawZero: false,
    generateLabelText: (tick: { usrCoords: number[] }) => formatTick(tick.usrCoords[coord]),
  })
  const [x0, x1, y0, y1] = spec.viewport
  const xStep = tickStep(x1 - x0, beamer ? 10 : 8)
  const yStep = tickStep(y1 - y0, beamer ? 10 : 8)
  for (const [axis, from, to] of [
    ['x', [0, 0], [1, 0]],
    ['y', [0, 0], [0, 1]],
  ] as const) {
    board.create('axis', [from, to], {
      strokeColor: ink,
      strokeWidth: beamer ? 2.5 : 1.8,
      highlight: false,
      name: axis,
      withLabel: true,
      label: {
        fontSize,
        strokeColor: ink,
        position: axis === 'x' ? 'rt' : 'rt',
        offset: axis === 'x' ? [-14, 14] : [10, -6],
      },
      ticks:
        axis === 'x'
          ? {
              ...tickStyle(xStep, 1),
              label: { fontSize, strokeColor: ink, offset: [0, -12], anchorX: 'middle' },
            }
          : {
              ...tickStyle(yStep, 2),
              label: {
                fontSize,
                strokeColor: ink,
                offset: [-8, 0],
                anchorX: 'right',
                anchorY: 'middle',
              },
            },
      lastArrow: { type: 2, size: beamer ? 8 : 6 },
    })
  }

  spec.functions.forEach((fn, i) => {
    let compiled: (x: number) => number
    try {
      const f = compileTerm(fn.term, ['x'])
      compiled = (x) => f({ x })
    } catch {
      return
    }
    const [x0, x1] = fn.domain ?? [spec.viewport[0], spec.viewport[1]]
    board.create('functiongraph', [compiled, x0, x1], {
      strokeColor: functionColor(fn.color, i),
      strokeWidth: beamer ? 4.5 : 3,
      highlight: false,
      fixed: true,
      name: fn.label ?? '',
      withLabel: Boolean(fn.label),
      label: { fontSize, strokeColor: ink, position: 'rt', offset: [-8, 12] },
    })
  })

  for (const p of spec.points ?? []) {
    board.create('point', [p.x, p.y], {
      name: p.label ?? '',
      withLabel: Boolean(p.label),
      fixed: true,
      highlight: false,
      showInfobox: false,
      size: beamer ? 6 : 4,
      face: 'o',
      fillColor: cssVar('--yellow', '#f5d77a'),
      strokeColor: ink,
      strokeWidth: beamer ? 2.5 : 2,
      label: { fontSize, strokeColor: ink, offset: [8, 10] },
    })
  }
}
