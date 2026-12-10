import { useContext, useRef, useState } from 'react'
import type { ImageSpec } from '../../../core/types'
import { Button, Input } from '../../../ui'
import styles from './ImageFields.module.css'
import { ImageUploadContext } from './imageUpload'

/** Bildadresse und Alternativtext; mit Freischaltung auch Hochladen. */
export function ImageFields({
  value,
  onChange,
}: {
  value: ImageSpec
  onChange(next: ImageSpec): void
}) {
  const upload = useContext(ImageUploadContext)
  const fileInput = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onFile(file: File | undefined) {
    if (!file || !upload) return
    setBusy(true)
    setError(null)
    try {
      const src = await upload(file)
      onChange({ ...value, src })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Hochladen fehlgeschlagen.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {upload && (
        <div className={styles.upload}>
          {value.src && <img className={styles.thumb} src={value.src} alt="" />}
          <Button tone="paper" size="sm" disabled={busy} onClick={() => fileInput.current?.click()}>
            {busy ? 'Wird hochgeladen …' : value.src ? 'Anderes Bild hochladen' : 'Bild hochladen'}
          </Button>
          <input
            ref={fileInput}
            className={styles.file}
            aria-label="Bilddatei"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(e) => {
              void onFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <span className={styles.hint}>Wird automatisch verkleinert (höchstens 1600 px).</span>
          {error && (
            <span role="alert" className={styles.error}>
              {error}
            </span>
          )}
        </div>
      )}
      <Input
        label="Bildadresse"
        hint={
          upload
            ? 'Wird beim Hochladen ausgefüllt – oder eine eigene Adresse eintragen.'
            : 'Datei aus der App (z. B. examples/parabel-skizze.svg) oder aus Supabase Storage.'
        }
        value={value.src}
        onChange={(e) => onChange({ ...value, src: e.target.value.trim() })}
      />
      <Input
        label="Beschreibung (Alternativtext)"
        hint="Was ist auf dem Bild zu sehen? Für Bildschirmleser."
        value={value.alt}
        onChange={(e) => onChange({ ...value, alt: e.target.value })}
      />
    </>
  )
}
