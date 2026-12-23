import {
  absDependencies,
  addDependencies,
  cosDependencies,
  create,
  divideDependencies,
  eDependencies,
  expDependencies,
  logDependencies,
  multiplyDependencies,
  parseDependencies,
  piDependencies,
  powDependencies,
  sinDependencies,
  sqrtDependencies,
  subtractDependencies,
  tanDependencies,
  unaryMinusDependencies,
  unaryPlusDependencies,
  type MathNode,
} from 'mathjs'

/*
 * Terme sicher auswerten (CLAUDE.md 2: mathjs, niemals eval).
 * Nur eine kleine mathjs-Instanz: Grundrechenarten, Potenzen und Standardfunktionen.
 * Jeder Term wird vor dem Auswerten geprüft – nur erlaubte Bausteine kommen durch.
 */
const math = create(
  {
    parseDependencies,
    addDependencies,
    subtractDependencies,
    multiplyDependencies,
    divideDependencies,
    powDependencies,
    unaryMinusDependencies,
    unaryPlusDependencies,
    sqrtDependencies,
    expDependencies,
    logDependencies,
    sinDependencies,
    cosDependencies,
    tanDependencies,
    absDependencies,
    piDependencies,
    eDependencies,
  },
  // keine komplexen Zahlen: Wurzel aus negativen Zahlen ergibt NaN (Lücke im Graphen)
  { number: 'number', predictable: true },
)

/** Zusätzliche Funktionen, die mathjs hier nicht mitbringt */
const EXTRA: Record<string, (x: number) => number> = {
  ln: Math.log,
  cbrt: Math.cbrt,
}

export const TERM_FUNCTIONS = ['sin', 'cos', 'tan', 'sqrt', 'cbrt', 'exp', 'ln', 'log', 'abs']
const CONSTANTS = ['pi', 'e']
const OPERATORS = new Set(['+', '-', '*', '/', '^'])

export class TermError extends Error {}

export type CompiledTerm = (vars: Record<string, number>) => number

/** Prüft den Term-Baum; wirft TermError mit verständlicher Meldung. */
function validate(node: MathNode, variables: readonly string[]) {
  node.traverse((n, _path, parent) => {
    switch (n.type) {
      case 'ConstantNode':
        if (typeof (n as MathNode & { value: unknown }).value !== 'number') {
          throw new TermError('Im Term sind nur Zahlen erlaubt, kein Text.')
        }
        return
      case 'ParenthesisNode':
        return
      case 'OperatorNode': {
        const op = (n as MathNode & { op: string }).op
        if (!OPERATORS.has(op))
          throw new TermError(`Das Zeichen „${op}“ ist im Term nicht erlaubt.`)
        return
      }
      case 'FunctionNode': {
        const name = (n as MathNode & { fn: { name?: string } }).fn.name ?? ''
        if (!TERM_FUNCTIONS.includes(name)) {
          throw new TermError(
            `Unbekannte Funktion „${name}“. Erlaubt: ${TERM_FUNCTIONS.join(', ')}.`,
          )
        }
        return
      }
      case 'SymbolNode': {
        const name = (n as MathNode & { name: string }).name
        // Funktionsname als Teil eines Funktionsaufrufs
        if (parent?.type === 'FunctionNode' && TERM_FUNCTIONS.includes(name)) return
        if (variables.includes(name) || CONSTANTS.includes(name)) return
        throw new TermError(
          `Unbekannte Variable „${name}“. Erlaubt: ${[...variables, ...CONSTANTS].join(', ')}.`,
        )
      }
      default:
        throw new TermError('Dieser Ausdruck ist im Term nicht erlaubt.')
    }
  })
}

/**
 * Übersetzt einen Term in mathjs-Syntax (z. B. `x^4 - 2*x^2`, `2x`, `sin(x)`) in eine Funktion.
 * Nicht reelle oder ungültige Werte ergeben NaN.
 */
export function compileTerm(term: string, variables: readonly string[] = ['x']): CompiledTerm {
  if (term.trim() === '') throw new TermError('Der Term ist leer.')
  if (term.length > 300) throw new TermError('Der Term ist zu lang.')
  let node: MathNode
  try {
    node = math.parse(term)
  } catch {
    throw new TermError(`„${term}“ ist kein gültiger Term.`)
  }
  validate(node, variables)
  const code = node.compile()
  return (vars) => {
    try {
      const value: unknown = code.evaluate({ ...EXTRA, ...vars })
      return typeof value === 'number' && Number.isFinite(value) ? value : NaN
    } catch {
      return NaN
    }
  }
}

/**
 * Term als LaTeX für die Anzeige (`0.5*x^3 - 4x` wird wie im Heft geschrieben), null bei
 * ungültigem Term. Malzeichen bleiben nur vor Ziffern stehen (3·4, aber 4x).
 */
export function termToTex(term: string, variables: readonly string[] = ['x']): string | null {
  if (termError(term, variables)) return null
  return math
    .parse(term)
    .toTex({ parenthesis: 'keep', implicit: 'hide' })
    .replace(/(\\cdot|~)(?!\s*\{?\s*\d)/g, ' ')
    .replace(/(\d)\.(\d)/g, '$1{,}$2')
}

/** Fehlermeldung zu einem Term oder null, wenn er gültig ist. */
export function termError(term: string, variables: readonly string[] = ['x']): string | null {
  try {
    compileTerm(term, variables)
    return null
  } catch (e) {
    return e instanceof TermError ? e.message : 'Ungültiger Term.'
  }
}
