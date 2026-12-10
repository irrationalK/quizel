import type { TeamHintDetail } from '../../core/types'

/** Gleiche Beschriftungen zusammenfassen, häufigste zuerst (Teamrunde) */
export function countLabels(labels: readonly string[]): NonNullable<TeamHintDetail['values']> {
  const counts = new Map<string, number>()
  for (const l of labels) counts.set(l, (counts.get(l) ?? 0) + 1)
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'de'))
}

/** Anzahl je Schlüssel (z. B. Options-ID) */
export function countKeys(keys: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const k of keys) counts[k] = (counts[k] ?? 0) + 1
  return counts
}
