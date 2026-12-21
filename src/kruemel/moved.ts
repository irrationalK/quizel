/**
 * Krümel hat eine eigene Adresse (VITE_KRUEMEL_URL, z. B. https://kruemel.pausenbrot.net/).
 * Wird die Seite noch unter der alten Adresse (…/kruemel.html neben Quizel) geöffnet – etwa über
 * den QR-Code einer früher gedruckten Karte –, geht es dorthin weiter; der #-Teil (Karten-Code)
 * bleibt erhalten. Gibt null zurück, wenn nichts zu tun ist.
 */
export function movedTarget(configured: string | undefined, here: Location | URL): string | null {
  const target = configured?.trim()
  if (!target) return null
  let url: URL
  try {
    url = new URL(target)
  } catch {
    return null
  }
  if (url.origin === here.origin) return null
  url.hash = here.hash
  return url.href
}
