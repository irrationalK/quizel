import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'

/**
 * Rückfrage (useConfirm) beantworten: Fenster per Titel finden, Button klicken, Fenster zurückgeben.
 * jsdom kennt showModal nicht – das <dialog> bleibt „geschlossen“ und hat dort keinen
 * berechneten Namen, daher Suche über das aria-label.
 */
export async function answerConfirm(title: string, button: string) {
  const dialog = await waitFor(() => {
    const found = screen
      .getAllByRole('dialog', { hidden: true })
      .find((d) => d.getAttribute('aria-label') === title)
    if (!found) throw new Error(`Keine Rückfrage „${title}“`)
    return found
  })
  await act(async () => {
    fireEvent.click(within(dialog).getByRole('button', { name: button, hidden: true }))
  })
  return dialog
}
