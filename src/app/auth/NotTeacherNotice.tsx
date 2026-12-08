import { useState } from 'react'
import { signOut } from '../../lib/auth'
import { Button, Card } from '../../ui'
import page from '../Page.module.css'

/** Angemeldet, aber nicht als Lehrkraft freigeschaltet. */
export function NotTeacherNotice() {
  const [busy, setBusy] = useState(false)
  return (
    <div className={page.narrow}>
      <Card tone="yellow-soft" pop className={page.stack}>
        <h2>Nicht freigeschaltet</h2>
        <p>
          Dieses Konto ist nicht als Lehrkraft freigeschaltet. Bitte die Administration um
          Freischaltung bitten.
        </p>
        <Button
          tone="paper"
          className={page.start}
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await signOut()
            } finally {
              setBusy(false)
            }
          }}
        >
          Abmelden
        </Button>
      </Card>
    </div>
  )
}
