/** Adresse der SuS-Seite von Lernkrümel */
export const KRUEMEL_URL = 'https://lernkruemel.pausenbrot.net/'

/**
 * Adresse im QR-Code der Karten: VITE_KRUEMEL_URL, falls gesetzt; im Entwicklungsserver die lokale
 * Seite …/kruemel.html (zum Testen), sonst https://lernkruemel.pausenbrot.net/.
 */
export function kruemelUrl(): string {
  const configured = import.meta.env.VITE_KRUEMEL_URL?.trim()
  if (configured) return configured
  if (import.meta.env.DEV) {
    return new URL('kruemel.html', new URL(import.meta.env.BASE_URL, location.origin)).href
  }
  return KRUEMEL_URL
}
