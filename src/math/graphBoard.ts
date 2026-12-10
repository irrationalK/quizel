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
  /** Pixel je Einheit (von JSXGraph gesetzt, ändert sich beim Vergrößern) */
  unitX?: number
  unitY?: number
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

/**
 * Seitenverhältnis genau aus dem Ausschnitt: eine Einheit ist in x- und y-Richtung gleich lang,
 * Kästchen sind quadratisch und Figuren unverzerrt.
 */
export function graphAspect(viewport: GraphSpec['viewport']): number {
  const [x0, x1, y0, y1] = viewport
  const ratio = (x1 - x0) / (y1 - y0)
  if (!Number.isFinite(ratio) || ratio <= 0) return 4 / 3
  return ratio
}

/**
 * Gemeinsamer Gitterabstand für x und y (quadratische Kästchen) – am Handy und am Beamer gleich,
 * damit überall gleich viele Kästchen zu zählen sind. Ohne Achsen (Geometrie) gibt es keine
 * Beschriftung, die eng werden könnte: dann bis zu 20 Kästchen, mindestens 1 Einheit je Kästchen.
 */
export function gridStep(viewport: GraphSpec['viewport'], axes = true): number {
  const [x0, x1, y0, y1] = viewport
  const range = Math.max(x1 - x0, y1 - y0)
  // Geometrie ohne Achsen: ganze Einheiten (keine halben Kästchen)
  return axes ? tickStep(range, 10) : Math.max(1, tickStep(range, 20))
}

/** Vielfache von `step` innerhalb von [from, to] */
export function gridValues(from: number, to: number, step: number): number[] {
  const values: number[] = []
  if (!(step > 0) || !(to > from)) return values
  for (let k = Math.ceil(from / step - 1e-9); k * step <= to + 1e-9 && values.length < 500; k++) {
    values.push(Math.round(k * step * 1e9) / 1e9)
  }
  return values
}

/** Kurzbeschreibung für Screenreader */
export function describeGraph(spec: GraphSpec): string {
  const fns = spec.functions.map((f) => (f.label ? `${f.label}: ${f.term}` : `y = ${f.term}`))
  const pts = (spec.points ?? []).map((p) => `${p.label ?? 'Punkt'} (${p.x} | ${p.y})`)
  const coord = ([x, y]: [number, number]) => `(${x} | ${y})`
  const segs = (spec.segments ?? []).map(
    (s) => `${s.label ?? 'Strecke'} von ${coord(s.from)} bis ${coord(s.to)}`,
  )
  const polys = (spec.polygons ?? []).map(
    (p) => `${p.label ?? 'Vieleck'} mit den Ecken ${p.points.map(coord).join(', ')}`,
  )
  const parts = [spec.axes === false ? 'Kästchengitter' : 'Koordinatensystem', ...fns, ...pts]
  parts.push(...segs, ...polys)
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

const axesParents = [
  ['x', [0, 0], [1, 0]],
  ['y', [0, 0], [0, 1]],
] as const

type Coord = [number, number]

/** Schwerpunkt der Ecken (Beschriftung eines Vielecks) */
export function centroid(points: Coord[]): Coord {
  const n = points.length || 1
  return [points.reduce((s, p) => s + p[0], 0) / n, points.reduce((s, p) => s + p[1], 0) / n]
}

/**
 * Richtung (Einheitsvektor) senkrecht zur Strecke, auf der die Beschriftung steht:
 * weg vom nächsten Vieleck (z. B. außen an der Seite eines Dreiecks), sonst nach oben bzw. rechts.
 */
export function labelNormal(from: Coord, to: Coord, polygons: Coord[][] = []): Coord {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  const len = Math.hypot(dx, dy) || 1
  let n: Coord = [-dy / len, dx / len]
  const mid: Coord = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
  const centers = polygons.map(centroid)
  if (centers.length) {
    const near = centers.reduce((a, b) =>
      Math.hypot(b[0] - mid[0], b[1] - mid[1]) < Math.hypot(a[0] - mid[0], a[1] - mid[1]) ? b : a,
    )
    const side = (near[0] - mid[0]) * n[0] + (near[1] - mid[1]) * n[1]
    if (side > 1e-9) n = [-n[0], -n[1]]
    else if (Math.abs(side) <= 1e-9 && (n[1] < 0 || (n[1] === 0 && n[0] < 0))) n = [-n[0], -n[1]]
  } else if (n[1] < 0 || (n[1] === 0 && n[0] < 0)) {
    n = [-n[0], -n[1]]
  }
  return n
}

/** Heller Rand um Beschriftungen: bleibt lesbar, auch wo eine Linie in der Nähe ist */
const LABEL_HALO =
  'text-shadow: 0 0 2px var(--paper), 0 0 3px var(--paper), 0 0 4px var(--paper); font-weight: 700;'

let jxgPromise: Promise<Jxg> | null = null
export function loadJxg(): Promise<Jxg> {
  jxgPromise ??= import('jsxgraph').then((m) => ((m as { default?: unknown }).default ?? m) as Jxg)
  return jxgPromise
}

/** Zeichnet Achsen, Gitter, Vielecke, Strecken, Funktionen und Punkte einer GraphSpec auf ein Board. */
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
  const [vx0, vx1, vy0, vy1] = spec.viewport
  const showAxes = spec.axes ?? true
  const step = gridStep(spec.viewport, showAxes)
  if (!showAxes && showGrid) {
    // Ohne Achsen zeichnen die Achsenstriche kein Gitter: eigene Linien im selben Abstand
    const line = {
      strokeColor: grid,
      strokeWidth: 1,
      layer: 1, // unter den Figuren, wie das eingebaute Gitter
      fixed: true,
      highlight: false,
      withLabel: false,
    }
    for (const x of gridValues(vx0, vx1, step))
      board.create(
        'segment',
        [
          [x, vy0],
          [x, vy1],
        ],
        line,
      )
    for (const y of gridValues(vy0, vy1, step))
      board.create(
        'segment',
        [
          [vx0, y],
          [vx1, y],
        ],
        line,
      )
  }
  for (const [axis, from, to] of showAxes ? axesParents : []) {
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
              ...tickStyle(step, 1),
              label: { fontSize, strokeColor: ink, offset: [0, -12], anchorX: 'middle' },
            }
          : {
              ...tickStyle(step, 2),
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

  const strokeWidth = beamer ? 4 : 2.5
  // Beschriftungen von Strecken und Vielecken: größer, mit Abstand zur Linie
  const labelSize = beamer ? 28 : 18
  const label = (x: () => number, y: () => number, text: string) =>
    board.create('text', [x, y, text], {
      fontSize: labelSize,
      strokeColor: ink,
      anchorX: 'middle',
      anchorY: 'middle',
      fixed: true,
      highlight: false,
      display: 'html',
      cssStyle: LABEL_HALO,
    })
  const polygonPoints = (spec.polygons ?? []).map((p) => p.points)
  ;(spec.polygons ?? []).forEach((poly, i) => {
    const color = functionColor(poly.color, i)
    board.create('polygon', poly.points, {
      fillColor: poly.fill ? color : 'none',
      fillOpacity: poly.fill ? 0.3 : 0,
      highlight: false,
      fixed: true,
      hasInnerPoints: false,
      withLabel: false,
      vertices: { visible: false, fixed: true, withLabel: false },
      borders: { strokeColor: color, strokeWidth, highlight: false, fixed: true },
    })
    if (poly.label) {
      const [cx, cy] = centroid(poly.points)
      label(
        () => cx,
        () => cy,
        poly.label,
      )
    }
  })

  ;(spec.segments ?? []).forEach((seg, i) => {
    board.create('segment', [seg.from, seg.to], {
      strokeColor: functionColor(seg.color, i),
      strokeWidth,
      dash: seg.dashed ? 2 : 0,
      highlight: false,
      fixed: true,
      withLabel: false,
    })
    if (seg.label) {
      const [nx, ny] = labelNormal(seg.from, seg.to, polygonPoints)
      const mx = (seg.from[0] + seg.to[0]) / 2
      const my = (seg.from[1] + seg.to[1]) / 2
      // Abstand in Pixeln: halbe Schrifthöhe plus Linie plus Luft
      const gap = labelSize * 0.75 + strokeWidth + 4
      label(
        () => mx + (nx * gap) / (board.unitX || 50),
        () => my + (ny * gap) / (board.unitY || 50),
        seg.label,
      )
    }
  })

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
