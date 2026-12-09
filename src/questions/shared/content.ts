import type { Content } from '../../core/types'

/**
 * Reihenfolge für den öffentlichen Teil: nach dem Inhalt selbst sortiert.
 * So verrät die Reihenfolge nichts über die Lösung (z. B. welches rechte Element
 * zu welchem linken gehört), ist aber bei jedem Aufruf gleich.
 * Rückgabe: ursprüngliche Indizes in öffentlicher Reihenfolge.
 */
export function contentOrder(items: readonly Content[]): number[] {
  const keys = items.map((c) => `${c.text ?? ''}\u0000${c.graph ? JSON.stringify(c.graph) : ''}`)
  return items.map((_, i) => i).sort((a, b) => (keys[a] < keys[b] ? -1 : keys[a] > keys[b] ? 1 : 0))
}

/** Kurzbeschreibung für Screenreader und Verteilungen */
export function contentLabel(c: Content): string {
  return c.text ?? 'Graph'
}
