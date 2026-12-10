import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { GraphSpec } from '../../../core/types'
import { GraphFields } from './GraphFields'

function Harness({ onSpec }: { onSpec(spec: GraphSpec): void }) {
  const [spec, setSpec] = useState<GraphSpec>({
    kind: 'graph',
    viewport: [-5, 5, -5, 5],
    functions: [],
  })
  return (
    <GraphFields
      value={spec}
      onChange={(next) => {
        setSpec(next)
        onSpec(next)
      }}
    />
  )
}

describe('GraphFields', () => {
  it('legt Strecken und Vielecke an und blendet Achsen aus', () => {
    const onSpec = vi.fn()
    render(<Harness onSpec={onSpec} />)
    const last = () => onSpec.mock.lastCall![0] as GraphSpec

    fireEvent.click(screen.getByRole('button', { name: '+ Strecke' }))
    fireEvent.change(screen.getByLabelText('bis y'), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('switch', { name: 'gestrichelt' }))
    expect(last().segments).toEqual([{ from: [0, 0], to: [2, 3], dashed: true }])

    fireEvent.click(screen.getByRole('button', { name: '+ Vieleck' }))
    expect(last().polygons?.[0].points).toHaveLength(4)
    fireEvent.click(screen.getByRole('button', { name: 'Ecke 4 von Vieleck 1 entfernen' }))
    expect(last().polygons?.[0].points).toHaveLength(3)
    // Ein Dreieck behält seine 3 Ecken
    expect(screen.getByRole('button', { name: 'Ecke 3 von Vieleck 1 entfernen' })).toHaveProperty(
      'disabled',
      true,
    )
    fireEvent.click(screen.getByRole('switch', { name: 'Fläche färben' }))
    expect(last().polygons?.[0].fill).toBe(true)

    fireEvent.click(screen.getByRole('switch', { name: 'Achsen zeigen' }))
    expect(last().axes).toBe(false)
  })

  it('weist auf sehr flache Ausschnitte hin', () => {
    render(<Harness onSpec={() => {}} />)
    fireEvent.change(screen.getByLabelText('x bis'), { target: { value: '30' } })
    expect(screen.getByText(/sehr breit und flach/)).toBeTruthy()
  })
})
