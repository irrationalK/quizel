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

/**
 * Laufendes Spiel dieses Geräts: Wer schon im Spiel ist und über das Logo zur Startseite kommt,
 * wird zurück ins Spiel geleitet. Gilt nur, solange die Spielansicht kürzlich offen war –
 * ein liegen gebliebenes Spiel versperrt die PIN-Eingabe so nicht dauerhaft.
 */
const CURRENT_KEY = 'quizel:current-game'
export const CURRENT_GAME_MAX_AGE_MS = 2 * 60 * 60 * 1000

export function rememberCurrentGame(gameId: string, now = Date.now()) {
  try {
    localStorage.setItem(CURRENT_KEY, JSON.stringify({ gameId, at: now }))
  } catch {
    // ohne Gedächtnis weiter
  }
}

export function forgetCurrentGame(gameId?: string) {
  try {
    if (gameId && recallCurrentGame(Infinity) !== gameId) return
    localStorage.removeItem(CURRENT_KEY)
  } catch {
    // ohne Gedächtnis weiter
  }
}

export function recallCurrentGame(
  maxAgeMs = CURRENT_GAME_MAX_AGE_MS,
  now = Date.now(),
): string | null {
  try {
    const raw = localStorage.getItem(CURRENT_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as { gameId?: unknown; at?: unknown }
    if (typeof value.gameId !== 'string' || typeof value.at !== 'number') return null
    return now - value.at <= maxAgeMs ? value.gameId : null
  } catch {
    return null
  }
}
