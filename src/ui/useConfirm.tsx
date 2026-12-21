import { useCallback, useState, type ReactNode } from 'react'
import { Button } from './Button'
import { Modal } from './Modal'
import styles from './Modal.module.css'

export type ConfirmOptions = {
  /** Frage als Überschrift, z. B. „Quiz löschen?“ */
  title: string
  /** Erklärung darunter (was passiert, was verloren geht) */
  message?: ReactNode
  /** Beschriftung des Bestätigen-Buttons, z. B. „Löschen“ */
  confirmLabel: string
  /** Löschen/Entfernen: Button in Pastellrot */
  danger?: boolean
}

type Pending = ConfirmOptions & { resolve(ok: boolean): void }

/**
 * Rückfrage im Quizel-Stil statt window.confirm.
 * `const { confirm, dialog } = useConfirm()` – `dialog` rendern, `await confirm({...})` liefert true/false.
 */
export function useConfirm() {
  const [pending, setPending] = useState<Pending | null>(null)

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setPending({ ...options, resolve })),
    [],
  )

  function close(ok: boolean) {
    pending?.resolve(ok)
    setPending(null)
  }

  const dialog = pending ? (
    <Modal title={pending.title} onClose={() => close(false)}>
      {pending.message && <p className={styles.message}>{pending.message}</p>}
      <div className={styles.actions}>
        {/* Abbrechen hat den Fokus: Enter/Leertaste löscht nie aus Versehen */}
        <Button tone="paper" data-autofocus onClick={() => close(false)}>
          Abbrechen
        </Button>
        <Button tone={pending.danger ? 'red-soft' : 'yellow'} onClick={() => close(true)}>
          {pending.confirmLabel}
        </Button>
      </div>
    </Modal>
  ) : null

  return { confirm, dialog }
}
