import page from '../app/Page.module.css'
import { Card } from '../ui'

/** Quiz-Bibliothek – folgt in Etappe 2. */
export function HostLibraryPage() {
  return (
    <div className={page.narrow}>
      <Card pop>
        <h2>Quiz-Bibliothek</h2>
        <p className={page.muted}>Kommt in Kürze.</p>
      </Card>
    </div>
  )
}
