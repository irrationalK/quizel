import { describe, expect, it } from 'vitest'
import { imageUrl } from './imageUrl'

describe('imageUrl', () => {
  it('lädt App-Bilder relativ zur Basis-URL', () => {
    expect(imageUrl('examples/parabel.png')).toBe(`${import.meta.env.BASE_URL}examples/parabel.png`)
  })
  it('lässt Storage-Adressen unverändert', () => {
    const src = 'https://abc.supabase.co/storage/v1/object/public/images/a.png'
    expect(imageUrl(src)).toBe(src)
  })
})
