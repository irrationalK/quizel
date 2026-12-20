/**
 * Adresse der SuS-Seite von Krümel (QR-Code der Karten). Bis Krümel eine eigene Adresse hat
 * (Etappe K3), liegt die Seite neben Quizel unter …/kruemel.html. Abweichend: VITE_KRUEMEL_URL.
 */
export function kruemelUrl(): string {
  const configured = import.meta.env.VITE_KRUEMEL_URL?.trim()
  if (configured) return configured
  return new URL('kruemel.html', new URL(import.meta.env.BASE_URL, location.origin)).href
}
