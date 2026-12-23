import { Segmented } from '../../ui'

export type ResultTab = 'people' | 'tags' | 'questions'

const LABEL: Record<ResultTab, string> = {
  people: 'Personen',
  tags: 'Themen',
  questions: 'Fragen',
}

/** Reiter „Personen · Themen · Fragen“ (Auswertung und Hausaufgabe) */
export function ResultTabs({
  tabs,
  value,
  onChange,
}: {
  tabs: readonly ResultTab[]
  value: ResultTab
  onChange(tab: ResultTab): void
}) {
  return (
    <Segmented
      label="Ansicht"
      hideLabel
      value={value}
      options={tabs.map((t) => ({ value: t, label: LABEL[t] }))}
      onChange={onChange}
    />
  )
}
