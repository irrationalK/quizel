/**
 * Tiere für Teams, Avatare und Zufallsnamen (CLAUDE.md 5.4).
 * Die ersten acht sind die Standard-Teams in dieser Reihenfolge.
 * Gleiche Liste (Schlüssel, Name, Geschlecht) wie `private.generate_nickname` in der Datenbank.
 */

/** Pastellfarben aus den Design-Tokens (ohne `--`). */
export type AnimalColor =
  'yellow' | 'yellow-soft' | 'red' | 'red-soft' | 'blue' | 'blue-soft' | 'green' | 'green-soft'

export const ANIMAL_COLORS: readonly AnimalColor[] = [
  'red',
  'blue',
  'yellow',
  'green',
  'red-soft',
  'blue-soft',
  'yellow-soft',
  'green-soft',
]

export type AnimalInfo = {
  key: string
  /** Einzahl, für Zufallsnamen: „Schlauer Fuchs“ */
  name: string
  /** Mehrzahl, als Teamname: „Füchse“ */
  plural: string
  gender: 'm' | 'f' | 'n'
  color: AnimalColor
}

export const ANIMALS = [
  { key: 'fox', name: 'Fuchs', plural: 'Füchse', gender: 'm', color: 'red' },
  { key: 'whale', name: 'Wal', plural: 'Wale', gender: 'm', color: 'blue' },
  { key: 'chick', name: 'Küken', plural: 'Küken', gender: 'n', color: 'yellow' },
  { key: 'frog', name: 'Frosch', plural: 'Frösche', gender: 'm', color: 'green' },
  { key: 'hedgehog', name: 'Igel', plural: 'Igel', gender: 'm', color: 'red-soft' },
  { key: 'owl', name: 'Eule', plural: 'Eulen', gender: 'f', color: 'blue-soft' },
  { key: 'panda', name: 'Panda', plural: 'Pandas', gender: 'm', color: 'yellow-soft' },
  { key: 'cat', name: 'Katze', plural: 'Katzen', gender: 'f', color: 'green-soft' },
  { key: 'bunny', name: 'Hase', plural: 'Hasen', gender: 'm', color: 'blue-soft' },
  { key: 'bear', name: 'Bär', plural: 'Bären', gender: 'm', color: 'red' },
  { key: 'mouse', name: 'Maus', plural: 'Mäuse', gender: 'f', color: 'green-soft' },
  { key: 'penguin', name: 'Pinguin', plural: 'Pinguine', gender: 'm', color: 'blue' },
  { key: 'koala', name: 'Koala', plural: 'Koalas', gender: 'm', color: 'green' },
  { key: 'lion', name: 'Löwe', plural: 'Löwen', gender: 'm', color: 'yellow' },
  { key: 'sheep', name: 'Schaf', plural: 'Schafe', gender: 'n', color: 'yellow-soft' },
  { key: 'otter', name: 'Otter', plural: 'Otter', gender: 'm', color: 'red-soft' },
] as const satisfies readonly AnimalInfo[]

export type AnimalKey = (typeof ANIMALS)[number]['key']

export const ANIMAL_KEYS: readonly AnimalKey[] = ANIMALS.map((a) => a.key)

export function isAnimalKey(key: unknown): key is AnimalKey {
  return typeof key === 'string' && (ANIMAL_KEYS as readonly string[]).includes(key)
}

export function animalInfo(key: string | null | undefined): AnimalInfo | null {
  return ANIMALS.find((a) => a.key === key) ?? null
}

/** Höchstzahl an Teams pro Spiel. */
export const MAX_TEAMS = 8

/** Standard-Teams 1–n (CLAUDE.md 5.4): Name, Farbe und Tier. */
export function defaultTeams(
  count: number,
): { name: string; color: AnimalColor; icon: AnimalKey }[] {
  return ANIMALS.slice(0, Math.max(0, Math.min(MAX_TEAMS, count))).map((a) => ({
    name: a.plural,
    color: a.color,
    icon: a.key,
  }))
}
