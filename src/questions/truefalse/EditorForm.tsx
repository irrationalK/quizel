import { Input, Segmented } from '../../ui'
import type { EditorFormProps } from '../types'
import type { TruefalseQuestion } from './schema'

export function TruefalseEditorForm({ question: q, onChange }: EditorFormProps<TruefalseQuestion>) {
  return (
    <>
      <Segmented
        label="Die Aussage ist …"
        value={q.correct ? 'true' : 'false'}
        options={[
          { value: 'true', label: 'richtig' },
          { value: 'false', label: 'falsch' },
        ]}
        onChange={(v) => onChange({ ...q, correct: v === 'true' })}
      />
      <Input
        label="Rückmeldung bei falscher Antwort (optional)"
        hint="z. B. ein Gegenbeispiel. Formeln mit $…$."
        value={q.feedbackWrong ?? ''}
        onChange={(e) => onChange({ ...q, feedbackWrong: e.target.value || undefined })}
      />
    </>
  )
}
