import page from './Page.module.css'

/** Startseite der Plattform mit Impressum und Datenschutzerklärung. */
export const SITE_URL = 'https://pausenbrot.net'

/** Kleine Links zu Impressum und Datenschutz (liegen auf der Plattform-Seite). */
export function LegalLinks() {
  return (
    <p className={page.muted}>
      <a href={`${SITE_URL}/impressum.html`}>Impressum</a> ·{' '}
      <a href={`${SITE_URL}/datenschutz.html`}>Datenschutz</a>
    </p>
  )
}
