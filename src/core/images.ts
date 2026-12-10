/** Bilder: Größe beim Verkleinern und Abgleich, welche hochgeladenen Bilder noch verwendet werden. */

/** Längste Seite nach dem Verkleinern (Free-Plan: Speicher und Datenverkehr sparen) */
export const MAX_IMAGE_SIDE = 1600
/** Höchstgröße je Datei (gleich wie im Bucket) */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024
/** Speicher im Supabase-Free-Plan */
export const STORAGE_LIMIT_BYTES = 1024 ** 3
/** Bilder, die jünger sind, werden beim Aufräumen nie gelöscht (Editor speichert evtl. gerade). */
export const CLEANUP_MIN_AGE_MS = 60 * 60 * 1000

/** Zielgröße: Seitenverhältnis bleibt, nie vergrößern. */
export function targetSize(width: number, height: number, max = MAX_IMAGE_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/** Alle Bildadressen in Fragen (Medien, Pin-Bretter, auch verschachtelt). */
export function collectImageUrls(values: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(values)) {
    for (const v of values) collectImageUrls(v, into)
  } else if (values && typeof values === 'object') {
    const obj = values as Record<string, unknown>
    if (obj.kind === 'image' && typeof obj.src === 'string' && obj.src) into.add(obj.src)
    for (const v of Object.values(obj)) collectImageUrls(v, into)
  }
  return into
}

export type StoredImage = { name: string; size: number; createdAt: string }

/** Dateien im eigenen Ordner, auf die keine Frage mehr verweist (und die alt genug sind). */
export function findUnusedImages(
  files: readonly StoredImage[],
  usedUrls: ReadonlySet<string>,
  publicUrl: (name: string) => string,
  now = Date.now(),
): StoredImage[] {
  return files.filter(
    (f) =>
      !usedUrls.has(publicUrl(f.name)) &&
      now - new Date(f.createdAt).getTime() >= CLEANUP_MIN_AGE_MS,
  )
}

const megabytes = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })

export function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(0, Math.round(bytes / 1024))} KB`
  return `${megabytes.format(bytes / 1024 / 1024)} MB`
}
