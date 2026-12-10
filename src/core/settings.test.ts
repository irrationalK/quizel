import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, resolveSettings, settingsForAnonymity, settingsSchema } from './settings'

describe('resolveSettings', () => {
  it('ergänzt Standardwerte', () => {
    expect(resolveSettings({})).toEqual(DEFAULT_SETTINGS)
  })

  it('ohne Punkte: keine Schnelligkeit, kein Einsatz, keine Rangliste', () => {
    const s = resolveSettings({
      scoring: false,
      speedPoints: true,
      confidence: 'stake',
      showLeaderboard: 'every',
    })
    expect(s.speedPoints).toBe(false)
    expect(s.confidence).toBe('off')
    expect(s.showLeaderboard).toBe('never')
  })

  it('volle Anonymität erzwingt Zufallsnamen und verbietet Kürzel-Listen', () => {
    const s = resolveSettings({
      anonymity: 'full',
      nicknameMode: 'roster',
      teamAssignment: 'roster',
    })
    expect(s.nicknameMode).toBe('generated')
    expect(s.teamAssignment).toBe('choose')
  })

  it('Mischen nur, wenn die Antworten am Gerät stehen', () => {
    expect(
      resolveSettings({ shuffleOptions: true, showQuestionOnDevice: false }).shuffleOptions,
    ).toBe(false)
  })
})

describe('settingsForAnonymity', () => {
  it('schaltet bei voller Anonymität die Punkte standardmäßig aus', () => {
    expect(settingsForAnonymity({ ...DEFAULT_SETTINGS, speedPoints: true }, 'full').scoring).toBe(
      false,
    )
    expect(settingsForAnonymity(DEFAULT_SETTINGS, 'beamer').scoring).toBe(true)
  })

  it('behält die übrigen Wahlen, damit sie beim Wieder-Einschalten zurückkommen', () => {
    const anon = settingsForAnonymity({ ...DEFAULT_SETTINGS, speedPoints: true }, 'full')
    expect(anon.speedPoints).toBe(true)
    expect(resolveSettings(anon).speedPoints).toBe(false)
    expect(resolveSettings({ ...anon, scoring: true }).speedPoints).toBe(true)
  })
})

describe('DEFAULT_SETTINGS', () => {
  it('Einzelspiel mit Punkten, ohne Schnelligkeit, Rangliste am Ende, freie Namen', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      scoring: true,
      speedPoints: false,
      showLeaderboard: 'end',
      nicknameMode: 'free',
    })
  })
})

describe('settingsSchema', () => {
  it('lehnt unbekannte Felder ab', () => {
    expect(settingsSchema.safeParse({ foo: 1 }).success).toBe(false)
  })
})
