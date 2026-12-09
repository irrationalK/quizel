import { describe, expect, it } from 'vitest'
import { contentOrder } from './content'

describe('contentOrder', () => {
  it('sortiert nach Inhalt, unabhängig von der Ausgangsreihenfolge', () => {
    const a = [{ text: 'c' }, { text: 'a' }, { text: 'b' }]
    expect(contentOrder(a).map((i) => a[i].text)).toEqual(['a', 'b', 'c'])
    const b = [{ text: 'b' }, { text: 'c' }, { text: 'a' }]
    expect(contentOrder(b).map((i) => b[i].text)).toEqual(['a', 'b', 'c'])
  })

  it('Graphen nach Text, dann nach Spezifikation', () => {
    const g = (term: string) => ({
      graph: {
        kind: 'graph' as const,
        viewport: [-1, 1, -1, 1] as [number, number, number, number],
        functions: [{ term }],
      },
    })
    const items = [g('x^2'), { text: 'Text' }, g('x')]
    expect(contentOrder(items)).toEqual([2, 0, 1])
  })
})
