import type { ReactNode } from 'react'
import type { Question } from '../../core/quizSchema'
import { DEFAULT_POINTS } from '../../core/scoring'
import type { Media } from '../../core/types'
import { MathText } from '../../math/MathText'
import { getLogicFor } from '../../questions/logicRegistry'
import { getModule } from '../../questions/registry'
import { OptionalNumberInput, TagsInput } from '../../questions/shared/editor/fields'
import { Menu, TextArea, Toggle } from '../../ui'
import styles from './Editor.module.css'
import { JsonFields } from './JsonFields'
import { MediaFields } from './MediaFields'
import { detailsSummary, mediaSummary } from './summaries'

type Props = {
  question: Question
  index: number
  errors: readonly string[]
  defaultTimeLimit: number
  onChange(next: Question): void
  onDuplicate(): void
  onRemove(): void
}

/** Zugeklappter Bereich; rechts steht kurz, was eingestellt ist */
function Fold({
  title,
  summary,
  children,
}: {
  title: string
  summary: string
  children: ReactNode
}) {
  return (
    <details className={styles.more}>
      <summary>
        <span>{title}</span>
        <MathText text={summary} className={styles.moreSummary} />
      </summary>
      <div className={styles.moreBody}>{children}</div>
    </details>
  )
}

/** Formular einer Frage: gemeinsame Felder + Formular des Aufgabentyps */
export function QuestionForm({
  question: q,
  index,
  errors,
  defaultTimeLimit,
  onChange,
  onDuplicate,
  onRemove,
}: Props) {
  const logic = getLogicFor(q)
  const mod = getModule(q.type)
  const set = (patch: Partial<Question>) => {
    const next = { ...q, ...patch } as Question
    // leere optionale Felder entfernen, damit das gespeicherte JSON schlank bleibt
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined) delete (next as Record<string, unknown>)[k]
    }
    onChange(next)
  }
  const Form = mod?.EditorForm

  return (
    <div className={styles.form}>
      <div className={styles.formHead}>
        <h2>
          Frage {index + 1} <span className={styles.typeName}>{logic.label}</span>
        </h2>
        <Menu
          size="sm"
          label="⋯"
          ariaLabel={`Aktionen für Frage ${index + 1}`}
          items={[
            { label: 'Duplizieren', onSelect: onDuplicate },
            { label: 'Löschen', tone: 'danger', onSelect: onRemove },
          ]}
        />
      </div>

      {errors.length > 0 && (
        <div role="alert" className={styles.errors}>
          <strong>Noch {errors.length === 1 ? 'ein Problem' : `${errors.length} Probleme`}:</strong>
          <ul>
            {errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <TextArea
        label={q.type === 'slide' ? 'Inhalt' : 'Aufgabentext'}
        hint="Formeln mit $…$ (z. B. $f(x)=x^2$), abgesetzt mit $$…$$, fett mit **…**."
        rows={3}
        placeholder={q.type === 'slide' ? 'Merksatz oder Erklärung …' : 'Was sollen die SuS tun?'}
        value={q.prompt}
        onChange={(e) => set({ prompt: e.target.value })}
      />

      {Form ? (
        <Form question={q} onChange={onChange} />
      ) : (
        <JsonFields question={q} onChange={onChange} />
      )}

      <Fold title="Graph oder Bild" summary={mediaSummary(q.media as Media | undefined)}>
        <MediaFields value={q.media as Media | undefined} onChange={(media) => set({ media })} />
      </Fold>

      {logic.hasAnswer && (
        <Fold title="Weitere Angaben" summary={detailsSummary(q, logic, defaultTimeLimit)}>
          <div className={styles.twoCols}>
            <div className={styles.timeField}>
              {q.timeLimit !== null && (
                <OptionalNumberInput
                  label="Zeitlimit (Sekunden)"
                  hint={`leer = Standard (${defaultTimeLimit} s)`}
                  placeholder={String(defaultTimeLimit)}
                  integer
                  min={5}
                  max={600}
                  value={q.timeLimit}
                  onChange={(timeLimit) => set({ timeLimit })}
                />
              )}
              <Toggle
                label="ohne Zeitlimit"
                hint={
                  q.timeLimit === null
                    ? 'Die Frage endet, wenn alle geantwortet haben oder du sie beendest.'
                    : undefined
                }
                checked={q.timeLimit === null}
                onChange={(off) => set({ timeLimit: off ? null : undefined })}
              />
            </div>
            {logic.scored && (
              <OptionalNumberInput
                label="Punkte"
                hint={`leer = ${DEFAULT_POINTS}`}
                placeholder={String(DEFAULT_POINTS)}
                integer
                min={0}
                max={10000}
                value={q.points}
                onChange={(points) => set({ points })}
              />
            )}
          </div>
          {logic.scored && (
            <TagsInput
              label="Themen"
              hint="Kommagetrennt, z. B. Symmetrie, Nullstellen – für die Auswertung nach Themen."
              value={q.tags ?? []}
              onChange={(tags) => set({ tags: tags.length ? tags : undefined })}
            />
          )}
          <TextArea
            label="Erklärung bei der Auflösung (optional)"
            rows={2}
            value={q.explanation ?? ''}
            onChange={(e) => set({ explanation: e.target.value || undefined })}
          />
        </Fold>
      )}
    </div>
  )
}
