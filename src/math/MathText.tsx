import katex from 'katex'
import 'katex/dist/katex.min.css'
import { Fragment, useMemo } from 'react'
import styles from './MathText.module.css'
import { parseMathText } from './parseMathText'

type MathTextProps = {
  text: string
  className?: string
  /** als Block (div) statt inline (span) */
  block?: boolean
}

function renderFormula(value: string, display: boolean): string | null {
  try {
    // trust: false → keine Links/HTML-Befehle; KaTeX escapt alle Eingaben
    return katex.renderToString(value, {
      displayMode: display,
      throwOnError: true,
      trust: false,
      strict: 'ignore',
      output: 'html',
    })
  } catch {
    return null
  }
}

/** Text mit Formeln: Markdown-light + KaTeX. Fließtext wird nie als HTML gerendert. */
export function MathText({ text, className, block = false }: MathTextProps) {
  const tokens = useMemo(() => parseMathText(text), [text])
  const Tag = block ? 'div' : 'span'
  return (
    <Tag className={[styles.root, className].filter(Boolean).join(' ')}>
      {tokens.map((t, i) => {
        if (t.kind === 'break') return <br key={i} />
        if (t.kind === 'math') {
          const html = renderFormula(t.value, t.display)
          if (html === null) {
            return (
              <code key={i} className={styles.error} title="Formel fehlerhaft">
                {t.value}
              </code>
            )
          }
          return (
            <span
              key={i}
              className={
                [t.display && styles.display, t.bold && styles.bold, t.italic && styles.italic]
                  .filter(Boolean)
                  .join(' ') || undefined
              }
              // KaTeX-Ausgabe (aus escaptem LaTeX erzeugt), nicht der Aufgabentext selbst
              dangerouslySetInnerHTML={{ __html: html }}
            />
          )
        }
        let node: React.ReactNode = t.value
        if (t.italic) node = <em>{node}</em>
        if (t.bold) node = <strong>{node}</strong>
        return <Fragment key={i}>{node}</Fragment>
      })}
    </Tag>
  )
}
