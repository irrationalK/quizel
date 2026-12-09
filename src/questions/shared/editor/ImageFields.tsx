import type { ImageSpec } from '../../../core/types'
import { Input } from '../../../ui'

/** Bildadresse und Alternativtext */
export function ImageFields({
  value,
  onChange,
}: {
  value: ImageSpec
  onChange(next: ImageSpec): void
}) {
  return (
    <>
      <Input
        label="Bildadresse"
        hint="Datei aus der App (z. B. examples/parabel-skizze.svg) oder aus Supabase Storage. Hochladen folgt."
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
