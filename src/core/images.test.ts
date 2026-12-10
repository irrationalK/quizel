import { describe, expect, it } from 'vitest'
import { collectImageUrls, findUnusedImages, formatBytes, targetSize } from './images'

describe('targetSize', () => {
  it('verkleinert die längere Seite auf 1600 px', () => {
    expect(targetSize(4000, 3000)).toEqual({ width: 1600, height: 1200 })
    expect(targetSize(1000, 5000)).toEqual({ width: 320, height: 1600 })
  })
  it('vergrößert kleine Bilder nicht', () => {
    expect(targetSize(800, 600)).toEqual({ width: 800, height: 600 })
  })
})

describe('collectImageUrls', () => {
  it('findet Bilder in Medien und Pin-Brettern, Graphen nicht', () => {
    const questions = [
      { type: 'mc', media: { kind: 'image', src: 'https://x/a.webp', alt: '' } },
      { type: 'pin', board: { kind: 'image', src: 'https://x/b.webp', alt: '' } },
      { type: 'mc', media: { kind: 'graph', functions: [] } },
      { type: 'pin', board: { kind: 'image', src: '', alt: '' } },
    ]
    expect([...collectImageUrls(questions)].sort()).toEqual([
      'https://x/a.webp',
      'https://x/b.webp',
    ])
  })
})

describe('findUnusedImages', () => {
  const url = (name: string) => `https://x/${name}`
  const now = Date.parse('2026-12-10T12:00:00Z')
  const files = [
    { name: 'u/a.webp', size: 1, createdAt: '2026-12-01T00:00:00Z' },
    { name: 'u/b.webp', size: 1, createdAt: '2026-12-01T00:00:00Z' },
    { name: 'u/neu.webp', size: 1, createdAt: '2026-12-10T11:30:00Z' },
  ]
  it('liefert nur nicht verwendete, ältere Bilder', () => {
    const unused = findUnusedImages(files, new Set([url('u/a.webp')]), url, now)
    expect(unused.map((f) => f.name)).toEqual(['u/b.webp'])
  })
})

describe('formatBytes', () => {
  it('KB und MB', () => {
    expect(formatBytes(250 * 1024)).toBe('250 KB')
    expect(formatBytes(1.5 * 1024 * 1024)).toBe('1,5 MB')
  })
})

describe('hochgeladene Bilder', () => {
  it('Adresse aus dem Bucket quiz-images ist als Bildquelle erlaubt', async () => {
    const { isAllowedImageSrc } = await import('./questionBase')
    expect(
      isAllowedImageSrc(
        'https://abcdefghijkl.supabase.co/storage/v1/object/public/quiz-images/0f8fad5b-d9cb-469f-a165-70867728950e/6ba7b810-9dad-11d1-80b4-00c04fd430c8.webp',
      ),
    ).toBe(true)
  })
})
