import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, resolveSettings } from './settings'
import {
  buildGameSetup,
  defaultTeam,
  parseCodes,
  presetCodes,
  readPresetTeams,
  resizeTeams,
  settingsForMode,
  validatePresetName,
  validateTeams,
  type TeamSpec,
} from './teams'

const team = (name: string, members: string[] = [], i = 0): TeamSpec => ({
  ...defaultTeam(i),
  name,
  members,
})

describe('parseCodes', () => {
  it('trennt an Komma, Semikolon und Zeilenumbruch', () => {
    expect(parseCodes('AB, CD;EF\nGH\r\n  IJ  ,,')).toEqual(['AB', 'CD', 'EF', 'GH', 'IJ'])
    expect(parseCodes('Alan  T.')).toEqual(['Alan T.'])
    expect(parseCodes('  ')).toEqual([])
  })
})

describe('resizeTeams', () => {
  it('füllt mit freien Standard-Teams auf und kürzt', () => {
    const four = resizeTeams([], 4)
    expect(four.map((t) => t.name)).toEqual(['Füchse', 'Wale', 'Küken', 'Frösche'])
    const custom = resizeTeams([{ ...defaultTeam(1), name: 'Blau' }], 3)
    expect(custom.map((t) => t.icon)).toEqual(['whale', 'fox', 'chick'])
    expect(resizeTeams(four, 1)).toHaveLength(2)
    expect(resizeTeams(four, 20)).toHaveLength(8)
  })
})

describe('validateTeams', () => {
  it('akzeptiert gültige Teams', () => {
    expect(validateTeams([team('A', ['x']), team('B', ['y'])], true)).toEqual([])
    expect(validateTeams([team('A'), team('B')], false)).toEqual([])
  })

  it('meldet Anzahl, Namen und Kürzel verständlich', () => {
    expect(validateTeams([team('A')], false)).toEqual(['Es braucht 2 bis 8 Teams.'])
    expect(validateTeams([team(' '), team('B')], false)).toEqual(['Team 1: Der Name fehlt.'])
    expect(validateTeams([team('Wale'), team('wale ')], false)).toEqual([
      'Team 2: „wale“ gibt es schon (Team 1).',
    ])
    expect(validateTeams([team('A', ['AB', 'ab']), team('B', ['CD'])], true)).toEqual([
      'Team 1: Das Kürzel „ab“ steht doppelt in der Liste.',
    ])
    expect(validateTeams([team('A', ['AB']), team('B', ['AB'])], true)).toEqual([
      'Team 2: Das Kürzel „AB“ steht schon bei Team 1.',
    ])
    expect(validateTeams([team('A', ['AB']), team('B')], true)).toEqual([
      'Team 2: Es fehlen Kürzel.',
    ])
    expect(validateTeams([team('A', ['x'.repeat(21)]), team('B', ['y'])], true)[0]).toMatch(
      /zu lang/,
    )
  })

  it('prüft den Listennamen', () => {
    expect(validatePresetName('  ')).toMatch(/Namen/)
    expect(validatePresetName('EF')).toBeNull()
  })
})

describe('readPresetTeams', () => {
  it('liest gespeicherte Teams und ersetzt Unbekanntes', () => {
    expect(
      readPresetTeams([
        { name: 'A', color: 'blue', icon: 'owl', members: ['AB'] },
        { name: 'B', color: '#123456', icon: 'dragon', members: ['CD', 3] },
      ]),
    ).toEqual([
      { name: 'A', color: 'blue', icon: 'owl', members: ['AB'] },
      { name: 'B', color: 'blue', icon: 'whale', members: ['CD'] },
    ])
    expect(readPresetTeams(null)).toEqual([])
  })
})

describe('buildGameSetup', () => {
  const teams = [team('A', [' AB ', 'CD'], 0), team('B', ['EF'], 1)]

  it('Teammodus mit und ohne Kürzel', () => {
    const roster = resolveSettings({ teamAssignment: 'roster' })
    expect(buildGameSetup('team', roster, teams)).toEqual({
      mode: 'team',
      teams: [
        { name: 'A', color: 'red', icon: 'fox', members: ['AB', 'CD'] },
        { name: 'B', color: 'blue', icon: 'whale', members: ['EF'] },
      ],
    })
    const choose = buildGameSetup('team', DEFAULT_SETTINGS, teams)
    expect(choose.mode === 'team' && choose.teams[0]).toEqual({
      name: 'A',
      color: 'red',
      icon: 'fox',
    })
  })

  it('Teammodus mit Kursliste: Namen getrennt von den Teams', () => {
    const s = resolveSettings({ teamAssignment: 'manual', nicknameMode: 'roster' })
    const setup = buildGameSetup('team', s, teams, ['Carl G.', 'Alan T.'])
    expect(setup.mode === 'team' && setup.codes).toEqual(['Alan T.', 'Carl G.'])
    expect(setup.mode === 'team' && setup.teams[0].members).toBeUndefined()
  })

  it('Einzelmodus mit Kursliste', () => {
    expect(
      buildGameSetup('single', resolveSettings({ nicknameMode: 'roster' }), teams, [
        'Carl G.',
        ' Alan  T. ',
        'Carl G.',
      ]),
    ).toEqual({ mode: 'single', codes: ['Alan T.', 'Carl G.'] })
    expect(buildGameSetup('single', DEFAULT_SETTINGS, teams)).toEqual({ mode: 'single' })
    expect(presetCodes([team('A', ['b', 'a', 'b'])])).toEqual(['a', 'b'])
  })
})

describe('settingsForMode', () => {
  it('Team-Liste: Name = Kürzel; Kursliste gilt auch im Teammodus', () => {
    const s = { ...DEFAULT_SETTINGS, nicknameMode: 'roster' as const }
    expect(settingsForMode(s, 'team').nicknameMode).toBe('roster')
    expect(
      settingsForMode({ ...DEFAULT_SETTINGS, teamAssignment: 'roster' }, 'team').nicknameMode,
    ).toBe('roster')
    expect(settingsForMode(s, 'single').nicknameMode).toBe('roster')
    // vollständige Anonymität schaltet die Team-Liste ab
    const full = resolveSettings(
      settingsForMode({ ...DEFAULT_SETTINGS, anonymity: 'full', teamAssignment: 'roster' }, 'team'),
    )
    expect([full.teamAssignment, full.nicknameMode]).toEqual(['choose', 'generated'])
  })
})
