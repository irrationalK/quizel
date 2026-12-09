/**
 * Merkt sich die PIN zu einem Spiel im Browser, damit ein in der Lobby entfernter
 * Spieler wieder zur Beitrittsseite findet (auch nach Neuladen).
 */
const key = (gameId: string) => `quizel:pin:${gameId}`

export function rememberPin(gameId: string, pin: string) {
  try {
    localStorage.setItem(key(gameId), pin)
  } catch {
    // privater Modus o. Ä.: ohne Gedächtnis weiter
  }
}

export function recallPin(gameId: string): string | null {
  try {
    return localStorage.getItem(key(gameId))
  } catch {
    return null
  }
}
