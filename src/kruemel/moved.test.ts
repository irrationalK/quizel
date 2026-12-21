import { describe, expect, it } from 'vitest'
import { movedTarget } from './moved'

describe('movedTarget', () => {
  const old = new URL('https://quizel.pausenbrot.net/kruemel.html#/karte/K7M2X9PQ')

  it('alte Adresse → neue Adresse mit Karten-Code', () => {
    expect(movedTarget('https://kruemel.pausenbrot.net/', old)).toBe(
      'https://kruemel.pausenbrot.net/#/karte/K7M2X9PQ',
    )
    expect(
      movedTarget(
        'https://kruemel.pausenbrot.net',
        new URL('https://quizel.pausenbrot.net/kruemel.html'),
      ),
    ).toBe('https://kruemel.pausenbrot.net/')
  })

  it('schon auf der neuen Adresse, ohne Einstellung oder ungültig: nichts', () => {
    expect(
      movedTarget('https://kruemel.pausenbrot.net/', new URL('https://kruemel.pausenbrot.net/#/')),
    ).toBeNull()
    expect(movedTarget(undefined, old)).toBeNull()
    expect(movedTarget(' ', old)).toBeNull()
    expect(movedTarget('kruemel', old)).toBeNull()
  })
})
