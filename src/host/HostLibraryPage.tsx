import page from '../app/Page.module.css'
import { Card, Sticker } from '../ui'
import { useAuth } from '../app/auth/AuthContext'

/** Quiz-Bibliothek – folgt in Etappe 2. */
export function HostLibraryPage() {
  const { session } = useAuth()
  return (
    <div className={page.narrow}>
      <Card pop className={page.stack}>
        <Sticker tone="green">angemeldet</Sticker>
        <h2>Quiz-Bibliothek</h2>
        <p className={page.muted}>
          Angemeldet als {session?.user.email}. Die Bibliothek folgt in Etappe 2.
        </p>
      </Card>
    </div>
  )
}
