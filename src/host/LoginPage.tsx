import page from '../app/Page.module.css'
import { Card } from '../ui'

/** Login Lehrkraft – folgt in Etappe 1. */
export function LoginPage() {
  return (
    <div className={page.narrow}>
      <Card pop>
        <h2>Anmeldung für Lehrkräfte</h2>
        <p className={page.muted}>Kommt in Kürze.</p>
      </Card>
    </div>
  )
}
