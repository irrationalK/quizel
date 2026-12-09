import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ANIMALS } from '../../core/animals'
import { Animal } from './Animal'

describe('<Animal/>', () => {
  it('zeichnet jedes Tier', () => {
    for (const a of ANIMALS) {
      const { container, unmount } = render(<Animal kind={a.key} />)
      const svg = container.querySelector('svg')!
      expect(svg.getAttribute('data-animal')).toBe(a.key)
      expect(svg.getAttribute('aria-hidden')).toBe('true')
      expect(svg.querySelector('g')!.getAttribute('fill')).toBe(`var(--${a.color})`)
      expect(svg.querySelectorAll('circle, ellipse, path, polygon').length).toBeGreaterThan(3)
      unmount()
    }
  })

  it('mit Titel als Bild, mit eigener Farbe', () => {
    render(<Animal kind="owl" title="Eule" color="var(--paper)" />)
    const img = screen.getByRole('img', { name: 'Eule' })
    expect(img.querySelector('g')!.getAttribute('fill')).toBe('var(--paper)')
  })

  it('zeichnet nichts bei unbekanntem Tier', () => {
    const { container } = render(<Animal kind="dragon" />)
    expect(container.innerHTML).toBe('')
    render(<Animal kind={null} />)
  })
})
