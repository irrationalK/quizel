import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MathText } from './MathText'

describe('MathText', () => {
  it('rendert Formeln mit KaTeX', () => {
    const { container } = render(<MathText text="$x^2$" />)
    expect(container.querySelector('.katex')).not.toBeNull()
  })

  it('rendert HTML im Text nie als HTML', () => {
    const { container } = render(<MathText text={'<img src=x onerror="alert(1)">'} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('<img')
  })

  it('zeigt fehlerhafte Formeln als Code statt abzustürzen', () => {
    const { container } = render(<MathText text={'$\\frac{1}{$'} />)
    expect(container.querySelector('code')?.textContent).toBe('\\frac{1}{')
  })

  it('blockiert gefährliche KaTeX-Befehle', () => {
    const { container } = render(<MathText text={'$\\href{javascript:alert(1)}{x}$'} />)
    expect(container.querySelector('a')).toBeNull()
  })
})
