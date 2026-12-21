import { describe, expect, it } from 'vitest'
import { resolveSettings } from '../../core/settings'
import { changedMoreSettings, setupSummary } from './setupSummary'

const base = { teamCount: 4, questionCount: 10 }

describe('setupSummary', () => {
  it('Einzelspiel mit Kursliste', () => {
    const { rows, short } = setupSummary({
      ...base,
      mode: 'single',
      settings: resolveSettings({ nicknameMode: 'roster', defaultTimeLimit: 60 }),
      courseName: 'EF Mathe',
    })
    expect(rows).toEqual([
      { label: 'Modus', value: 'Einzeln' },
      { label: 'Namen', value: 'Kursliste EF Mathe' },
      { label: 'Anzeige', value: 'Namen zeigen' },
      { label: 'Punkte', value: 'Rangliste am Ende' },
      { label: 'Zeit', value: '60 s je Frage' },
    ])
    expect(short).toBe('Einzeln · Kursliste EF Mathe · Punkte · 60 s')
  })

  it('Teamspiel mit Teamrunde, späterem Start und ohne gewählte Liste', () => {
    const { rows } = setupSummary({
      ...base,
      mode: 'team',
      settings: resolveSettings({
        teamAssignment: 'roster',
        nicknameMode: 'roster',
        teamRound: true,
        speedPoints: true,
        startIndex: 2,
      }),
    })
    expect(rows.map((r) => r.value)).toEqual([
      'Teams nach Team-Liste',
      'Kürzel aus – Liste wählen',
      'Namen zeigen',
      'Rangliste am Ende, Schnelligkeit zählt, Team: Durchschnitt',
      'an, 45 s',
      '30 s je Frage',
      'bei Frage 3',
    ])
  })

  it('ohne Punkte, vollständig anonym', () => {
    const { rows } = setupSummary({
      ...base,
      mode: 'team',
      settings: resolveSettings({ scoring: false, anonymity: 'full', teamAssignment: 'random' }),
    })
    expect(rows.slice(0, 4).map((r) => r.value)).toEqual([
      '4 Teams, zufällig',
      'Zufallsnamen',
      'vollständig anonym',
      'aus',
    ])
  })

  it('zählt geänderte weitere Einstellungen', () => {
    expect(changedMoreSettings(resolveSettings({}))).toBe(0)
    expect(
      changedMoreSettings(resolveSettings({ shuffleOptions: true, allowLateJoin: false })),
    ).toBe(2)
  })
})
