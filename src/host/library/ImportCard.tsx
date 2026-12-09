import { useRef, useState } from 'react'
import { parseQuizJson } from '../../core/quizSchema'
import { createQuiz } from '../../lib/quizzes'
import { Button, Card } from '../../ui'
import page from '../../app/Page.module.css'
import styles from './Library.module.css'

/** JSON-Import per Datei oder Einfügen (CLAUDE.md 8). */
export function ImportCard({ onImported }: { onImported(id: string): void }) {
  const [text, setText] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function importText(json: string) {
    setErrors([])
    const parsed = parseQuizJson(json)
    if (!parsed.ok) {
      setErrors(parsed.errors)
      return
    }
    setBusy(true)
    try {
      const id = await createQuiz(parsed.value)
      setText('')
      onImported(id)
    } catch (e) {
      setErrors([e instanceof Error ? e.message : 'Das Quiz konnte nicht gespeichert werden.'])
    } finally {
      setBusy(false)
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    await importText(await file.text())
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <Card tone="blue-soft" className={page.stack}>
      <h3>Quiz importieren</h3>
      <p className={page.muted}>
        JSON-Datei im Quizel-Format auswählen oder den Inhalt unten einfügen.
      </p>
      <div className={styles.actions}>
        <Button tone="paper" disabled={busy} onClick={() => fileRef.current?.click()}>
          Datei auswählen …
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </div>
      <label className={styles.pasteLabel}>
        JSON einfügen
        <textarea
          className={styles.textarea}
          value={text}
          rows={5}
          spellCheck={false}
          placeholder='{ "format": "quizel", "version": 1, … }'
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <Button
        tone="yellow"
        className={page.start}
        disabled={busy || text.trim() === ''}
        onClick={() => void importText(text)}
      >
        Importieren
      </Button>
      {errors.length > 0 && (
        <div role="alert" className={styles.errors}>
          <strong>Das Quiz konnte nicht importiert werden:</strong>
          <ul>
            {errors.slice(0, 20).map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
          {errors.length > 20 && <p>… und {errors.length - 20} weitere Fehler.</p>}
        </div>
      )}
    </Card>
  )
}
