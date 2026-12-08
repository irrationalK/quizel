import { describe, expect, it } from 'vitest'
import { displayUrl, formatPin, joinUrl } from './joinUrl'

describe('joinUrl', () => {
  it('baut die Beitritts-URL aus Origin und Pfad', () => {
    expect(joinUrl('042017', { origin: 'https://example.org', pathname: '/quizel/' })).toBe(
      'https://example.org/quizel/#/join/042017',
    )
  })
  it('zeigt die URL kurz an', () => {
    expect(displayUrl({ host: 'example.org', pathname: '/quizel/' })).toBe('example.org/quizel')
  })
  it('gruppiert die PIN', () => {
    expect(formatPin('042017')).toBe('042 017')
  })
})
