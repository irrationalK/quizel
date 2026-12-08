/**
 * Uhrabgleich mit dem Server (CLAUDE.md 3.3).
 * Alle Zeitpunkte kommen von der Datenbank; Geräte korrigieren nur ihre Anzeige.
 */

/** Eine Messung: lokale Sende-/Empfangszeit und die vom Server gemeldete Zeit (alles in ms). */
export type ClockSample = { sentAt: number; receivedAt: number; serverTime: number }

/**
 * Wandelt einen Postgres-Zeitstempel (timestamptz) in Millisekunden um.
 * Toleriert Mikrosekunden, Leerzeichen statt „T“ und Kurzformen wie „+00“.
 */
export function parseServerTimestamp(value: string): number {
  const normalized = value
    .trim()
    .replace(' ', 'T')
    .replace(/(\.\d{3})\d+/, '$1')
    .replace(/([+-]\d{2})$/, '$1:00')
  const ms = Date.parse(normalized)
  if (Number.isNaN(ms)) {
    throw new Error(`Ungültiger Server-Zeitstempel: ${value}`)
  }
  return ms
}

/** Abweichung Server − Gerät; die Serverzeit gilt für die Mitte der Laufzeit. */
export function offsetFromSample(sample: ClockSample): number {
  return sample.serverTime - (sample.sentAt + sample.receivedAt) / 2
}

export function roundTrip(sample: ClockSample): number {
  return sample.receivedAt - sample.sentAt
}

/** Nimmt die Messung mit der kürzesten Laufzeit (geringste Unsicherheit). */
export function estimateClockOffset(samples: readonly ClockSample[]): number {
  if (samples.length === 0) {
    throw new Error('Keine Messwerte für den Uhrabgleich')
  }
  const best = samples.reduce((a, b) => (roundTrip(b) < roundTrip(a) ? b : a))
  return Math.round(offsetFromSample(best))
}

/** Aktuelle Serverzeit aus Sicht des Geräts. */
export function correctedNow(offsetMs: number, localNow: number = Date.now()): number {
  return localNow + offsetMs
}

/** Verbleibende Zeit bis `endsAt` (Serverzeit), nie negativ. */
export function remainingMs(
  endsAt: number,
  offsetMs: number,
  localNow: number = Date.now(),
): number {
  return Math.max(0, endsAt - correctedNow(offsetMs, localNow))
}
