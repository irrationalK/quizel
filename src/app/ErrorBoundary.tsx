import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card } from '../ui'
import page from './Page.module.css'
import { isChunkError } from './reload'

type Props = { children: ReactNode; home?: string }
type State = { error: unknown }

/**
 * Fängt Fehler beim Anzeigen einer Seite ab – statt einer weißen Seite gibt es einen Hinweis
 * mit „Neu laden“. Wird per key (Adresse) zurückgesetzt, „Zurück“ funktioniert also weiter.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: unknown): State {
    return { error }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Seite konnte nicht angezeigt werden', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (error === null) return this.props.children
    const outdated = isChunkError(error)
    return (
      <div className={page.narrow}>
        <Card tone="red-soft" pop>
          <h2>{outdated ? 'Neue Version verfügbar' : 'Hoppla – da ist etwas schiefgelaufen'}</h2>
          <p>
            {outdated
              ? 'Quizel wurde gerade aktualisiert. Lade die Seite neu, um weiterzumachen.'
              : 'Die Seite konnte nicht angezeigt werden. Meist hilft es, sie neu zu laden.'}
          </p>
          <div className={page.row}>
            <Button onClick={() => window.location.reload()}>Neu laden</Button>
            <Link to={this.props.home ?? '/'}>Zur Startseite</Link>
          </div>
        </Card>
      </div>
    )
  }
}
