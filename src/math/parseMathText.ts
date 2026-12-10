/**
 * Zerlegt Aufgabentexte in Fließtext und Formeln (CLAUDE.md 7.1):
 * Markdown-light (**fett**, *kursiv*, Zeilenumbrüche) + KaTeX ($…$ inline, $$…$$ abgesetzt).
 * `\$` steht für ein echtes Dollarzeichen. Es wird nie HTML aus dem Text erzeugt.
 */

export type InlineToken =
  | { kind: 'text'; value: string; bold?: boolean; italic?: boolean }
  | { kind: 'math'; value: string; display: boolean; bold?: boolean; italic?: boolean }
  | { kind: 'break' }

/** Platzhalter für Formeln, damit **fett** und *kursiv* auch über Formeln hinweg wirken */
const OPEN = '\uE000'
const CLOSE = '\uE001'
const PLACEHOLDER = /\uE000(\d+)\uE001/g

export function parseMathText(input: string): InlineToken[] {
  const formulas: { value: string; display: boolean }[] = []
  let text = ''
  let i = 0

  while (i < input.length) {
    const ch = input[i]
    if (ch === '\\' && input[i + 1] === '$') {
      text += '$'
      i += 2
      continue
    }
    if (ch === OPEN || ch === CLOSE) {
      i++ // Platzhalter-Zeichen im Text nicht zulassen
      continue
    }
    if (ch === '$') {
      const display = input[i + 1] === '$'
      const open = display ? 2 : 1
      const end = findClosing(input, i + open, display)
      if (end === -1) {
        // kein schließendes $ → als Text behandeln
        text += input.slice(i, i + open)
        i += open
        continue
      }
      const value = input.slice(i + open, end).trim()
      if (value) {
        text += `${OPEN}${formulas.length}${CLOSE}`
        formulas.push({ value, display })
      }
      i = end + open
      continue
    }
    text += ch
    i++
  }

  // Markdown auf dem Text mit Platzhaltern, danach Formeln wieder einsetzen
  const tokens: InlineToken[] = []
  for (const t of parseMarkdownLight(text)) {
    if (t.kind !== 'text') {
      tokens.push(t)
      continue
    }
    const style = {
      ...(t.bold ? { bold: true } : {}),
      ...(t.italic ? { italic: true } : {}),
    }
    let last = 0
    for (const m of t.value.matchAll(PLACEHOLDER)) {
      if (m.index > last) tokens.push({ ...t, value: t.value.slice(last, m.index) })
      tokens.push({ kind: 'math', ...formulas[Number(m[1])], ...style })
      last = m.index + m[0].length
    }
    if (last < t.value.length) tokens.push({ ...t, value: t.value.slice(last) })
  }
  return tokens
}

function findClosing(s: string, from: number, display: boolean): number {
  for (let j = from; j < s.length; j++) {
    if (s[j] === '\\') {
      j++ // escapte Zeichen innerhalb der Formel überspringen
      continue
    }
    if (s[j] === '$') {
      if (!display) return j
      if (s[j + 1] === '$') return j
    }
  }
  return -1
}

/** **fett**, *kursiv* bzw. _kursiv_ und Zeilenumbrüche */
function parseMarkdownLight(text: string): InlineToken[] {
  const out: InlineToken[] = []
  const lines = text.split(/\r?\n/)
  lines.forEach((line, li) => {
    if (li > 0) out.push({ kind: 'break' })
    const re = /\*\*(.+?)\*\*|\*(.+?)\*|_(.+?)_/g
    let last = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(line))) {
      if (m.index > last) out.push({ kind: 'text', value: line.slice(last, m.index) })
      if (m[1] !== undefined) out.push({ kind: 'text', value: m[1], bold: true })
      else out.push({ kind: 'text', value: m[2] ?? m[3], italic: true })
      last = m.index + m[0].length
    }
    if (last < line.length) out.push({ kind: 'text', value: line.slice(last) })
  })
  return out
}
