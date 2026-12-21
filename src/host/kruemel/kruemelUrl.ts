/**
 * Adresse der SuS-Seite von Krümel (QR-Code der Karten): VITE_KRUEMEL_URL (im Deploy aus der
 * Variable KRUEMEL_URL, z. B. https://kruemel.pausenbrot.net/), sonst …/kruemel.html neben Quizel.
 */
export function kruemelUrl(): string {
  const configured = import.meta.env.VITE_KRUEMEL_URL?.trim()
  if (configured) return configured
  return new URL('kruemel.html', new URL(import.meta.env.BASE_URL, location.origin)).href
}
