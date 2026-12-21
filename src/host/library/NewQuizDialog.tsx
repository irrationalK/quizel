import { useRef, useState, type DragEvent } from 'react'
import page from '../../app/Page.module.css'
import { Button } from '../../ui'
import { downloadAiGuide } from './aiGuide'
import { Modal } from './FolderDialogs'
import styles from './Library.module.css'
import type { QuizImport } from './useQuizImport'

export type NewQuizStep = 'choose' | 'file' | 'ai'

type Props = {
  /** Import-Zustand (geteilt mit dem Ablegen auf der Bibliothek) */
  quizImport: QuizImport
  onBlank(): void
  onClose(): void
  /** geöffneter Ordner, in den das Quiz kommt */
  folderName?: string
  initialStep?: NewQuizStep
  busyBlank?: boolean
}

/** „+ Neues Quiz“: leer beginnen, Datei importieren oder mit KI erstellen (CLAUDE.md 8). */
export function NewQuizDialog({
  quizImport,
  onBlank,
  onClose,
  folderName,
  initialStep = 'choose',
  busyBlank = false,
}: Props) {
  const [step, setStep] = useState<NewQuizStep>(initialStep)
  const where = folderName ? ` in „${folderName}“` : ''
  const title =
    step === 'file'
      ? `Quiz${where} importieren`
      : step === 'ai'
        ? 'Quiz mit KI erstellen'
        : `Neues Quiz${where}`

  return (
    <Modal title={title} onClose={onClose} wide>
      {step === 'choose' && (
        <div className={styles.choices}>
          <ChoiceCard
            icon="✎"
            title="Leer beginnen"
            text="Fragen selbst im Editor anlegen."
            disabled={busyBlank}
            onClick={onBlank}
          />
          <ChoiceCard
            icon="⇪"
            title="Datei importieren"
            text="Eine Quizel-Datei (.json) öffnen, z. B. von einer Kollegin."
            onClick={() => setStep('file')}
          />
          <ChoiceCard
            icon="✦"
            title="Mit KI erstellen"
            text="Eine KI schreibt das Quiz, du importierst ihre Datei."
            onClick={() => setStep('ai')}
          />
        </div>
      )}

      {step === 'ai' && (
        <div className={page.stack}>
          <ol className={styles.aiSteps}>
            <li>
              <strong>Anleitung herunterladen</strong>
              <span className={page.muted}>Sie erklärt der KI das Quizel-Format.</span>
              <Button tone="paper" size="sm" onClick={downloadAiGuide}>
                KI-Anleitung herunterladen
              </Button>
            </li>
            <li>
              <strong>Der KI geben</strong>
              <span className={page.muted}>
                Anleitung anhängen und Thema, Klasse und Anzahl der Fragen nennen, z. B. „10 Fragen
                zu Brüchen, Klasse 6“.
              </span>
            </li>
            <li>
              <strong>Datei hier ablegen</strong>
              <span className={page.muted}>
                Die Antwort der KI als Datei speichern oder einfügen.
              </span>
            </li>
          </ol>
          <ImportArea quizImport={quizImport} />
        </div>
      )}

      {step === 'file' && <ImportArea quizImport={quizImport} />}

      {step !== 'choose' && (
        <button type="button" className={styles.backLink} onClick={() => setStep('choose')}>
          ← andere Möglichkeit wählen
        </button>
      )}
    </Modal>
  )
}

function ChoiceCard({
  icon,
  title,
  text,
  disabled,
  onClick,
}: {
  icon: string
  title: string
  text: string
  disabled?: boolean
  onClick(): void
}) {
  return (
    <button type="button" className={styles.choice} disabled={disabled} onClick={onClick}>
      <span className={styles.choiceIcon} aria-hidden="true">
        {icon}
      </span>
      <strong>{title}</strong>
      <span className={styles.choiceText}>{text}</span>
    </button>
  )
}

/** Ablagefläche für eine Datei, dazu JSON einfügen und Fehlerliste */
function ImportArea({ quizImport }: { quizImport: QuizImport }) {
  const { busy, errors, importText } = quizImport
  const [text, setText] = useState('')
  const [over, setOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function onFile(file: File | undefined) {
    if (!file) return
    await importText(await file.text())
    if (fileRef.current) fileRef.current.value = ''
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    e.stopPropagation()
    setOver(false)
    void onFile(e.dataTransfer.files[0])
  }

  return (
    <div className={page.stack}>
      <div
        className={over ? `${styles.dropZone} ${styles.dropOver}` : styles.dropZone}
        onDragOver={(e) => {
          e.preventDefault()
          e.stopPropagation()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        <span>{busy ? 'Wird importiert …' : 'Datei hierher ziehen'}</span>
        <span className={page.muted}>oder</span>
        <Button size="sm" disabled={busy} onClick={() => fileRef.current?.click()}>
          Datei auswählen …
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          data-testid="quiz-file"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </div>
      <details className={styles.paste}>
        <summary>Oder den Text einfügen</summary>
        <div className={page.stack}>
          <textarea
            className={styles.textarea}
            aria-label="JSON einfügen"
            value={text}
            rows={6}
            spellCheck={false}
            placeholder='{ "format": "quizel", "version": 1, … }'
            onChange={(e) => setText(e.target.value)}
          />
          <Button
            className={styles.importSubmit}
            disabled={busy || text.trim() === ''}
            onClick={() => void importText(text)}
          >
            Importieren
          </Button>
        </div>
      </details>
      {errors.length > 0 && <ImportErrors errors={errors} />}
    </div>
  )
}

export function ImportErrors({ errors }: { errors: string[] }) {
  return (
    <div role="alert" className={styles.errors}>
      <strong>Das Quiz konnte nicht importiert werden:</strong>
      <ul>
        {errors.slice(0, 20).map((e, i) => (
          <li key={i}>{e}</li>
        ))}
      </ul>
      {errors.length > 20 && <p>… und {errors.length - 20} weitere Fehler.</p>}
    </div>
  )
}
