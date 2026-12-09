import { Input } from '../../ui'
import type { EditorFormProps } from '../types'
import type { SlideQuestion } from './schema'

export function SlideEditorForm({ question: q, onChange }: EditorFormProps<SlideQuestion>) {
  return (
    <Input
      label="Überschrift (optional)"
      value={q.title ?? ''}
      onChange={(e) => onChange({ ...q, title: e.target.value || undefined })}
    />
  )
}
