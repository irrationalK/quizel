import { Link, useParams } from 'react-router-dom'
import page from '../app/Page.module.css'
import { Card, Sticker } from '../ui'

/** Ziel des QR-Codes – der Beitritt folgt in Etappe 2. */
export function JoinPage() {
  const { pin } = useParams()
  return (
    <div className={page.narrow}>
      <Card pop className={page.stack}>
        <Sticker tone="blue">PIN {pin}</Sticker>
        <h2>Gleich geht’s los</h2>
        <p className={page.muted}>Der Beitritt zu Spielen ist noch in Arbeit.</p>
      </Card>
      <Link to="/">Andere PIN eingeben</Link>
    </div>
  )
}
