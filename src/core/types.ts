/** Gemeinsame Typen der Spiellogik (unabhängig von Supabase). */

export type QuestionType =
  | 'mc'
  | 'truefalse'
  | 'order'
  | 'pin'
  | 'number'
  | 'match'
  | 'categorize'
  | 'slider'
  | 'finderror'
  | 'poll'
  | 'slide'

export type GameStatus = 'lobby' | 'question' | 'closed' | 'reveal' | 'leaderboard' | 'finished'

export type GameMode = 'single' | 'team'

export type GraphSpec = {
  kind: 'graph'
  viewport: [number, number, number, number]
  grid?: boolean
  functions: { term: string; color?: string; label?: string; domain?: [number, number] }[]
  points?: { x: number; y: number; label?: string }[]
  /** Strecken (auch senkrecht), z. B. Seiten einer Figur */
  segments?: GraphSegment[]
  /** Vielecke (Rechteck, Dreieck …), wahlweise pastell gefüllt */
  polygons?: GraphPolygon[]
  /** Achsen zeigen (Standard true); ohne Achsen bleibt nur das Kästchengitter */
  axes?: boolean
}

export type GraphCoord = [number, number]
export type GraphSegment = {
  from: GraphCoord
  to: GraphCoord
  color?: string
  dashed?: boolean
  label?: string
}
export type GraphPolygon = { points: GraphCoord[]; color?: string; fill?: boolean; label?: string }

export type ImageSpec = { kind: 'image'; src: string; alt: string }

export type Media = GraphSpec | ImageSpec

/** Inhalt, der Text ODER Graph sein kann (CLAUDE.md 7.2) */
export type Content = { text?: string; graph?: GraphSpec }

/** Gemeinsame Felder jeder Frage (CLAUDE.md 7.1) */
export type BaseQuestion = {
  id: string
  type: QuestionType
  prompt: string
  media?: Media
  /** Sekunden; fehlt = Spiel-Standard, null = ohne Zeitlimit */
  timeLimit?: number | null
  points?: number
  tags?: string[]
  explanation?: string
}

/** Öffentlicher Teil einer Frage – wird an SuS-Geräte geschickt, enthält KEINE Lösung. */
export type PublicQuestion = {
  index: number
  id: string
  type: QuestionType
  prompt: string
  media?: Media
  tags: string[]
  timeLimit: number | null
  points: number
  /** typabhängige Daten ohne Lösung */
  data: unknown
  /** Frage mit Teamrunde (CLAUDE.md 6.6): Runde 1 allein, Runde 2 im Team */
  teamRound?: boolean
}

/** Ergebnis eines Prüf-Moduls */
export type CheckResult = {
  /** 0..1, Teilpunkte möglich */
  correctness: number
  /** Rückmeldung zur gewählten (falschen) Option */
  feedback?: string
}

/** Antwortverteilung: Schlüssel (z. B. Options-ID) → Anzahl */
export type Distribution = {
  counts: Record<string, number>
  total: number
}

/** Was nach dem Auflösen öffentlich angezeigt wird */
export type RevealInfo = {
  index: number
  /** typabhängige Lösung, z. B. richtige Options-IDs */
  solution: unknown
  distribution: Distribution
  /** Anteil richtiger Antworten (correctness = 1) bzw. null bei Umfragen */
  correctShare: number | null
  explanation?: string
  /** nur Teamrunde: Runde 1 (allein) zum Vergleich; distribution/correctShare oben = Runde 2 */
  round1?: { distribution: Distribution; correctShare: number | null }
}

/**
 * Verteilung der Antworten aus Runde 1 innerhalb eines Teams (Teamrunde, CLAUDE.md 6.6).
 * Ohne Namen und ohne Angabe, was richtig ist; nur für Mitglieder dieses Teams lesbar.
 */
export type TeamHint = {
  /** aktive Mitglieder zu Beginn von Runde 2 */
  members: number
  /** Antworten in Runde 1 */
  answered: number
  /** verschiedene gültige Antworten */
  distinct: number
} & TeamHintDetail

/** Typabhängige Zusatzangaben (vom Aufgabentyp berechnet) */
export type TeamHintDetail = {
  /** Anzahl je Antwort-Schlüssel, z. B. Options-ID (mc, truefalse) */
  counts?: Record<string, number>
  /** zusammengefasste Werte, z. B. „x₁ = 2“ (number, slider, finderror) */
  values?: { label: string; count: number }[]
  /** gesetzte Pins (pin) */
  pins?: { x: number; y: number }[]
}

export type LeaderboardEntry = {
  playerId: string
  rank: number
  /** leer, wenn Namen am Beamer verborgen sind */
  nickname: string | null
  avatar: string | null
  score: number
  /** Stand vor der letzten Frage (nur Zwischenstand, für die Animation) */
  previousScore?: number
  previousRank?: number
}

export type Leaderboard = {
  /** Top-Liste für den Beamer (leer bei Anonymität); im Zwischenstand evtl. mehr als 5 (siehe buildLeaderboard) */
  top: LeaderboardEntry[]
  /** Platz je Spieler-ID – jedes Gerät sieht so nur seine eigene Platzierung */
  ranks: Record<string, number>
  playerCount: number
  final: boolean
  /** nur am Ende: Tags je Frage für die persönliche Zusammenfassung */
  questionTags?: (string[] | null)[]
  /** nur Teammodus: alle Teams nach Platz (Teamnamen sind nie anonym) */
  teams?: TeamLeaderboardEntry[]
}

export type TeamLeaderboardEntry = {
  teamId: string
  rank: number
  name: string
  color: string | null
  icon: string | null
  score: number
  /** aktive Mitglieder */
  size: number
  /** Stand vor der letzten Frage (nur Zwischenstand, für die Animation) */
  previousScore?: number
  previousRank?: number
}
