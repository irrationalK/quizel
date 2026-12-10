/** Bilder hochladen, auflisten und aufräumen (Supabase Storage, Bucket quiz-images). */
import { BackendError } from '../core/backend'
import {
  collectImageUrls,
  findUnusedImages,
  MAX_IMAGE_BYTES,
  targetSize,
  type StoredImage,
} from '../core/images'
import { requireSupabase } from './supabase'

const BUCKET = 'quiz-images'

/** Darf die angemeldete Lehrkraft Bilder hochladen? (vorerst nur einzeln freigeschaltet) */
export async function canUploadImages(): Promise<boolean> {
  const { data, error } = await requireSupabase().rpc('can_upload_images')
  if (error) return false
  return data === true
}

export function publicImageUrl(name: string): string {
  return requireSupabase().storage.from(BUCKET).getPublicUrl(name).data.publicUrl
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
}

/** Verkleinert im Browser auf höchstens 1600 px und speichert als WebP (sonst JPEG). */
export async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    throw new BackendError('unknown', 'Bitte ein Foto oder eine Grafik (JPEG, PNG, WebP) wählen.')
  }
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new BackendError('unknown', 'Das Bild konnte nicht gelesen werden.')
  }
  const { width, height } = targetSize(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new BackendError('unknown', 'Das Bild konnte nicht verkleinert werden.')
  // weißer Hintergrund, falls JPEG nötig wird (Transparenz)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  for (const quality of [0.8, 0.65, 0.5]) {
    let blob = await canvasToBlob(canvas, 'image/webp', quality)
    // ältere Safari-Versionen können kein WebP erzeugen
    if (!blob || blob.type !== 'image/webp')
      blob = await canvasToBlob(canvas, 'image/jpeg', quality)
    if (blob && blob.size <= MAX_IMAGE_BYTES) return blob
  }
  throw new BackendError('unknown', 'Das Bild ist auch verkleinert noch größer als 2 MB.')
}

/** Lädt ein Bild verkleinert hoch und liefert die öffentliche Adresse. */
export async function uploadImage(file: File): Promise<string> {
  const supabase = requireSupabase()
  const blob = await compressImage(file)
  const { data: session } = await supabase.auth.getSession()
  const userId = session.session?.user.id
  if (!userId) throw new BackendError('unknown', 'Bitte erneut anmelden.')
  const ext = blob.type === 'image/webp' ? 'webp' : 'jpg'
  // zufälliger Name: nicht erratbar, und Browser dürfen ihn dauerhaft zwischenspeichern
  const name = `${userId}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from(BUCKET).upload(name, blob, {
    contentType: blob.type,
    cacheControl: '31536000',
    upsert: false,
  })
  if (error) {
    throw new BackendError('unknown', `Hochladen fehlgeschlagen (${error.message}).`)
  }
  return publicImageUrl(name)
}

export async function listMyImages(): Promise<StoredImage[]> {
  const { data, error } = await requireSupabase().rpc('my_images')
  if (error) throw new BackendError('unknown', 'Die Bilder konnten nicht geladen werden.')
  return ((data ?? []) as { name: string; size: number; created_at: string }[]).map((r) => ({
    name: r.name,
    size: Number(r.size),
    createdAt: r.created_at,
  }))
}

/** Belegter Speicher des ganzen Projekts in Byte */
export async function storageUsedBytes(): Promise<number> {
  const { data, error } = await requireSupabase().rpc('storage_used_bytes')
  if (error) throw new BackendError('unknown', 'Der Speicherverbrauch konnte nicht geladen werden.')
  return Number(data ?? 0)
}

/**
 * Löscht eigene Bilder, die in keinem eigenen Quiz mehr vorkommen.
 * Bilder der letzten Stunde bleiben (Editor speichert evtl. gerade).
 */
export async function deleteUnusedImages(): Promise<{ count: number; bytes: number }> {
  const supabase = requireSupabase()
  const { data, error } = await supabase.from('quizzes').select('questions')
  if (error) throw new BackendError('unknown', 'Die Quizze konnten nicht geladen werden.')
  const used = collectImageUrls((data ?? []).map((r) => r.questions))
  const unused = findUnusedImages(await listMyImages(), used, publicImageUrl)
  if (unused.length === 0) return { count: 0, bytes: 0 }
  const { error: removeError } = await supabase.storage
    .from(BUCKET)
    .remove(unused.map((f) => f.name))
  if (removeError) throw new BackendError('unknown', 'Löschen fehlgeschlagen.')
  return { count: unused.length, bytes: unused.reduce((s, f) => s + f.size, 0) }
}
