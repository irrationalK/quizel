import { Link } from 'react-router-dom'
import { Card } from '../ui'
import page from './Page.module.css'

export function NotFoundPage() {
  return (
    <div className={page.narrow}>
      <Card tone="red-soft" pop>
        <h2>Seite nicht gefunden</h2>
        <p>
          Diese Adresse gibt es nicht. <Link to="/">Zur Startseite</Link>
        </p>
      </Card>
    </div>
  )
}
