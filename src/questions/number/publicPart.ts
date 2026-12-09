import type { NumberPublic, NumberQuestion } from './schema'

/** Nur Felder und Hinweise – keine Lösung, keine Toleranz. */
export function numberPublicPart(q: NumberQuestion): NumberPublic {
  return {
    fields: q.fields.map((f) => ({ label: f.label, kind: f.kind })),
    unordered: q.unordered ?? false,
    allowNone: q.allowNone ?? false,
  }
}
