import { describe, expect, it } from 'vitest'
import {
  CARD_ALPHABET,
  cardCodeFromText,
  cardUrl,
  formatCardCode,
  generateCardCode,
  isCardCode,
  normalizeCardCode,
} from './cards'

describe('Karten-Codes', () => {
  it('Alphabet ohne verwechselbare Zeichen', () => {
    for (const c of '01OIL') expect(CARD_ALPHABET).not.toContain(c)
    expect(CARD_ALPHABET).toHaveLength(31)
  })

  it('vereinheitlicht Eingaben', () => {
    expect(normalizeCardCode(' k7m2 - x9pq ')).toBe('K7M2X9PQ')
    expect(formatCardCode('k7m2x9pq')).toBe('K7M2-X9PQ')
    expect(isCardCode('K7M2-X9PQ')).toBe(true)
    expect(isCardCode('K7M2-X9P')).toBe(false)
    expect(isCardCode('K7M2-X9P0')).toBe(false) // 0 kommt nicht vor
  })

  it('erzeugt gültige Codes', () => {
    for (let i = 0; i < 50; i++) expect(isCardCode(generateCardCode())).toBe(true)
    expect(generateCardCode(() => 0)).toBe('AAAAAAAA')
    expect(generateCardCode(() => 0.9999999)).toBe('99999999')
  })

  it('Adresse im QR-Code und zurück', () => {
    const url = cardUrl('https://lernkruemel.pausenbrot.net/', 'k7m2-x9pq')
    expect(url).toBe('https://lernkruemel.pausenbrot.net/#/karte/K7M2X9PQ')
    expect(cardCodeFromText(url)).toBe('K7M2X9PQ')
    expect(cardUrl('https://quizel.pausenbrot.net/kruemel.html', 'K7M2X9PQ')).toBe(
      'https://quizel.pausenbrot.net/kruemel.html#/karte/K7M2X9PQ',
    )
    expect(cardCodeFromText('K7M2-X9PQ')).toBe('K7M2X9PQ')
    expect(cardCodeFromText('https://example.org/')).toBeNull()
  })
})
