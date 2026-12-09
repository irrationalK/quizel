import { resolveSettings } from '../../core/settings'
import { TagsInput } from '../../questions/shared/editor/fields'
import { Input, TextArea } from '../../ui'
import { SettingsForm } from '../setup/SettingsForm'
import styles from './Editor.module.css'
import { diffSettings, type EditorQuiz } from './editorState'

export function QuizSettingsForm({
  quiz,
  issues,
  onChange,
}: {
  quiz: EditorQuiz
  issues: readonly string[]
  onChange(next: EditorQuiz): void
}) {
  const set = (patch: Partial<EditorQuiz>) => onChange({ ...quiz, ...patch })
  return (
    <div className={styles.form}>
      <div className={styles.formHead}>
        <h2>Quiz</h2>
      </div>
      {issues.length > 0 && (
        <div role="alert" className={styles.errors}>
          <ul>
            {issues.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}
      <Input
        label="Titel"
        value={quiz.title}
        maxLength={200}
        error={quiz.title.trim() ? undefined : 'Titel fehlt.'}
        onChange={(e) => set({ title: e.target.value })}
      />
      <TextArea
        label="Beschreibung (optional)"
        rows={2}
        maxLength={2000}
        value={quiz.description}
        onChange={(e) => set({ description: e.target.value })}
      />
      <TagsInput
        label="Schlagwörter"
        hint="Kommagetrennt, z. B. EF, ganzrationale Funktionen – für die Suche in der Bibliothek."
        value={quiz.tags}
        onChange={(tags) => set({ tags })}
      />
      <section className={styles.settings}>
        <h3>Standard-Einstellungen beim Spielstart</h3>
        <p className={styles.muted}>Lassen sich beim Starten eines Spiels noch ändern.</p>
        <SettingsForm
          value={resolveSettings(quiz.settings)}
          onChange={(s) => set({ settings: diffSettings(s) })}
        />
      </section>
    </div>
  )
}
