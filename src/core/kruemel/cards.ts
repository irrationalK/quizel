// Zugangskarten für Lernkrümel: 8 Zeichen ohne Verwechslungsgefahr (kein 0/O, 1/I/L).
// Gleiches Alphabet wie private.kruemel_new_code in der Datenbank.

export const CARD_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const CARD_LENGTH = 8

/** Eingabe vereinheitlichen: Großbuchstaben, nur Buchstaben und Ziffern. */
export function normalizeCardCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** Kann das ein Karten-Code sein? (Prüft nur das Format.) */
export function isCardCode(input: string): boolean {
  const code = normalizeCardCode(input)
  return code.length === CARD_LENGTH && [...code].every((c) => CARD_ALPHABET.includes(c))
}

/** Anzeige in zwei Vierergruppen: K7M2-X9PQ */
export function formatCardCode(code: string): string {
  const c = normalizeCardCode(code)
  return c.length === CARD_LENGTH ? `${c.slice(0, 4)}-${c.slice(4)}` : c
}

/** Neuer Code (für das lokale Backend; in Supabase erzeugt die Datenbank den Code). */
export function generateCardCode(random: () => number = Math.random): string {
  let code = ''
  for (let i = 0; i < CARD_LENGTH; i++) {
    code += CARD_ALPHABET[Math.floor(random() * CARD_ALPHABET.length) % CARD_ALPHABET.length]
  }
  return code
}

/** Adresse im QR-Code der Karte. */
export function cardUrl(base: string, code: string): string {
  const clean = base.replace(/\/+$/, '')
  // Seite als Datei (…/kruemel.html) oder als eigene Adresse (https://kruemel.…)
  const sep = /\.html$/.test(clean) ? '' : '/'
  return `${clean}${sep}#/karte/${normalizeCardCode(code)}`
}

/** Code aus einem gescannten Text (Adresse oder nur Code), sonst null. */
export function cardCodeFromText(text: string): string | null {
  const m = /#\/karte\/([A-Za-z0-9-]+)/.exec(text)
  const candidate = m ? m[1] : text
  return isCardCode(candidate) ? normalizeCardCode(candidate) : null
}
