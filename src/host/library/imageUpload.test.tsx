import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ImageSpec } from '../../core/types'
import { ImageFields } from '../../questions/shared/editor/ImageFields'
import { ImageUploadContext } from '../../questions/shared/editor/imageUpload'
import { ImageStorage, type ImageStorageApi } from './ImageStorage'
import { answerConfirm } from '../../test/confirm'

function Fields({ onSrc }: { onSrc?(src: string): void }) {
  const [value, setValue] = useState<ImageSpec>({ kind: 'image', src: '', alt: '' })
  return (
    <ImageFields
      value={value}
      onChange={(v) => {
        setValue(v)
        onSrc?.(v.src)
      }}
    />
  )
}

describe('ImageFields', () => {
  it('ohne Freischaltung: kein Hochladen, nur Adresse', () => {
    render(<Fields />)
    expect(screen.queryByRole('button', { name: 'Bild hochladen' })).toBeNull()
    expect(screen.getByRole('textbox', { name: /Bildadresse/ })).toBeTruthy()
  })

  it('mit Freischaltung: Datei hochladen setzt die Adresse', async () => {
    const upload = vi.fn(async () => 'https://storage/quiz-images/u/x.webp')
    const onSrc = vi.fn()
    render(
      <ImageUploadContext.Provider value={upload}>
        <Fields onSrc={onSrc} />
      </ImageUploadContext.Provider>,
    )
    expect(screen.getByRole('button', { name: 'Bild hochladen' })).toBeTruthy()
    const file = new File(['x'], 'foto.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByLabelText('Bilddatei'), { target: { files: [file] } })
    await waitFor(() => expect(onSrc).toHaveBeenCalledWith('https://storage/quiz-images/u/x.webp'))
    expect(upload).toHaveBeenCalledWith(file)
    expect(screen.getByRole('button', { name: 'Anderes Bild hochladen' })).toBeTruthy()
  })

  it('zeigt Fehler beim Hochladen', async () => {
    const upload = vi.fn(async () => {
      throw new Error('Das Bild ist auch verkleinert noch größer als 2 MB.')
    })
    render(
      <ImageUploadContext.Provider value={upload}>
        <Fields />
      </ImageUploadContext.Provider>,
    )
    fireEvent.change(screen.getByLabelText('Bilddatei'), {
      target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
    })
    expect((await screen.findByRole('alert')).textContent).toMatch(/2 MB/)
  })
})

function api(overrides: Partial<ImageStorageApi> = {}): ImageStorageApi {
  return {
    canUploadImages: async () => true,
    storageUsedBytes: async () => 300 * 1024 * 1024,
    listMyImages: async () => [{ size: 200 * 1024 }, { size: 100 * 1024 }],
    deleteUnusedImages: async () => ({ count: 1, bytes: 100 * 1024 }),
    ...overrides,
  }
}

describe('ImageStorage', () => {
  it('ohne Freischaltung unsichtbar', async () => {
    const a = api({ canUploadImages: async () => false })
    const { container } = render(<ImageStorage api={a} />)
    await new Promise((r) => setTimeout(r, 0))
    expect(container.textContent).toBe('')
  })

  it('zeigt Verbrauch und räumt auf', async () => {
    const a = api()
    const del = vi.spyOn(a, 'deleteUnusedImages')
    render(<ImageStorage api={a} />)
    expect(
      await screen.findByText(/300 MB von 1 GB belegt · deine Bilder: 2 \(300 KB\)/),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Nicht verwendete Bilder löschen' }))
    await answerConfirm('Ungenutzte Bilder löschen?', 'Löschen')
    expect(await screen.findByText('1 Bild gelöscht (100 KB frei).')).toBeTruthy()
    expect(del).toHaveBeenCalledOnce()
  })
})
