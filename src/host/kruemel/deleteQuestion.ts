import type { ConfirmOptions } from '../../ui'

/** Rückfrage vor dem Löschen einer Hausaufgabe (Liste und Übersicht) */
export function deleteQuestion(title: string, courseName: string): ConfirmOptions {
  return {
    title: `Hausaufgabe „${title}“ löschen?`,
    message: `Alle Ergebnisse von ${courseName} werden gelöscht. Das lässt sich nicht rückgängig machen.`,
    confirmLabel: 'Löschen',
    danger: true,
  }
}
