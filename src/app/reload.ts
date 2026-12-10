/**
 * Nach einem neuen Deploy gibt es die Dateien der alten Version nicht mehr. Ein noch offener
 * Tab kann Seiten dann nicht nachladen – einmal neu laden holt die aktuelle Version.
 * Höchstens einmal in kurzer Zeit, damit ein echter Fehler nicht zur Endlosschleife wird.
 */
const KEY = 'quizel-reloaded-at'
const WINDOW_MS = 30_000

export function reloadOnce(now = Date.now()): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0)
    if (now - last < WINDOW_MS) return false
    sessionStorage.setItem(KEY, String(now))
  } catch {
    return false
  }
  window.location.reload()
  return true
}

/** Fehler beim Nachladen eines Programmteils (Netz oder veraltete Version) */
export function isChunkError(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error)
  return /dynamically imported module|Importing a module script failed|error loading dynamically|ChunkLoadError|Failed to fetch/i.test(
    text,
  )
}

/** import() mit Neuladen bei veralteter Version (für React.lazy) */
export function importWithReload<T>(load: () => Promise<T>): Promise<T> {
  return load().catch((error: unknown) => {
    // Neuladen läuft: nicht zusätzlich einen Fehler anzeigen
    if (isChunkError(error) && reloadOnce()) return new Promise<T>(() => undefined)
    throw error
  })
}
