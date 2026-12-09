import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ANIMALS, ANIMAL_COLORS, MAX_TEAMS, animalInfo, defaultTeams, isAnimalKey } from './animals'
import { generateNickname } from './names'

describe('Tiere', () => {
  it('hat 16 verschiedene Tiere, jede Farbe zweimal', () => {
    expect(ANIMALS).toHaveLength(16)
    expect(new Set(ANIMALS.map((a) => a.key)).size).toBe(16)
    for (const c of ANIMAL_COLORS) {
      expect(ANIMALS.filter((a) => a.color === c)).toHaveLength(2)
    }
  })

  it('Standard-Teams nach CLAUDE.md 5.4', () => {
    expect(defaultTeams(4)).toEqual([
      { name: 'Füchse', color: 'red', icon: 'fox' },
      { name: 'Wale', color: 'blue', icon: 'whale' },
      { name: 'Küken', color: 'yellow', icon: 'chick' },
      { name: 'Frösche', color: 'green', icon: 'frog' },
    ])
    expect(defaultTeams(20)).toHaveLength(MAX_TEAMS)
    expect(defaultTeams(8).map((t) => t.color)).toEqual([...ANIMAL_COLORS])
  })

  it('erkennt Schlüssel', () => {
    expect(isAnimalKey('otter')).toBe(true)
    expect(isAnimalKey('dragon')).toBe(false)
    expect(isAnimalKey(null)).toBe(false)
    expect(animalInfo('lion')?.name).toBe('Löwe')
    expect(animalInfo(undefined)).toBeNull()
  })

  it('stimmt mit der neuesten Datenbank-Liste überein', () => {
    const dir = join(__dirname, '../../supabase/migrations')
    const file = readdirSync(dir)
      .sort()
      .filter((f) =>
        readFileSync(join(dir, f), 'utf8').includes('function private.generate_nickname'),
      )
      .at(-1)!
    const sql = readFileSync(join(dir, file), 'utf8')
    const rows = [...sql.matchAll(/\['([^']+)', '([mfn])', '([a-z]+)'\]/g)].map((m) => [
      m[1],
      m[2],
      m[3],
    ])
    expect(rows).toEqual(ANIMALS.map((a) => [a.name, a.gender, a.key]))
  })
})

describe('Zufallsnamen', () => {
  it('passendes Adjektiv-Ende je Geschlecht', () => {
    const seq = (values: number[]) => {
      let i = 0
      return () => values[i++ % values.length]
    }
    // Tier-Index 14 = Schaf (n), Stamm 0 = Schlau
    const sheep = generateNickname(() => false, seq([14 / 16 + 0.01, 0]))
    expect(sheep).toEqual({ nickname: 'Schlaues Schaf', avatar: 'sheep' })
    const mouse = generateNickname(() => false, seq([10 / 16 + 0.01, 0]))
    expect(mouse).toEqual({ nickname: 'Schlaue Maus', avatar: 'mouse' })
  })
})
