/** Zufallsnamen „freundliches Adjektiv + Tier“ (CLAUDE.md 5.4) – gleiche Liste wie in der Datenbank. */

export const ANIMALS = [
  { key: 'fox', name: 'Fuchs', gender: 'm' },
  { key: 'whale', name: 'Wal', gender: 'm' },
  { key: 'chick', name: 'Küken', gender: 'n' },
  { key: 'frog', name: 'Frosch', gender: 'm' },
  { key: 'hedgehog', name: 'Igel', gender: 'm' },
  { key: 'owl', name: 'Eule', gender: 'f' },
  { key: 'panda', name: 'Panda', gender: 'm' },
  { key: 'cat', name: 'Katze', gender: 'f' },
] as const

const STEMS = [
  'Schlau',
  'Flink',
  'Mutig',
  'Fröhlich',
  'Klug',
  'Neugierig',
  'Lustig',
  'Pfiffig',
  'Munter',
  'Heiter',
  'Flott',
  'Wach',
  'Tapfer',
  'Sonnig',
  'Kühn',
  'Gemütlich',
  'Fleißig',
  'Ruhig',
]

const ENDING = { m: 'er', f: 'e', n: 'es' } as const

export function generateNickname(
  isTaken: (name: string) => boolean,
  random: () => number = Math.random,
): { nickname: string; avatar: string } {
  for (let attempt = 1; attempt <= 60; attempt++) {
    const animal = ANIMALS[Math.floor(random() * ANIMALS.length)]
    const stem = STEMS[Math.floor(random() * STEMS.length)]
    const nickname =
      attempt > 40
        ? `${animal.name} ${10 + Math.floor(random() * 990)}`
        : `${stem}${ENDING[animal.gender]} ${animal.name}`
    if (!isTaken(nickname)) return { nickname, avatar: animal.key }
  }
  throw new Error('nickname_generation_failed')
}
