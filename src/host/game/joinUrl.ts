/** Beitritts-URL für QR-Code und Anzeige, z. B. https://quizel.pausenbrot.net/#/join/123456 */
export function joinUrl(
  pin: string,
  location: Pick<Location, 'origin' | 'pathname'> = window.location,
) {
  return `${location.origin}${location.pathname}#/join/${pin}`
}

/** Kurze Anzeige ohne https:// und Raute-Pfad */
export function displayUrl(location: Pick<Location, 'host' | 'pathname'> = window.location) {
  return `${location.host}${location.pathname}`.replace(/\/$/, '')
}

/** PIN lesbar gruppieren: 123456 → „123 456“ */
export function formatPin(pin: string) {
  return pin.length === 6 ? `${pin.slice(0, 3)} ${pin.slice(3)}` : pin
}
