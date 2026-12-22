import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { advance } from '../../core/hostFlow'
import { resolveSettings } from '../../core/settings'
import { defaultTeam } from '../../core/teams'
import type { BaseQuestion } from '../../core/types'
import { getLogicFor } from '../../questions/logicRegistry'
import { TestRun } from './testRun'

const questions = [
  getLogicFor({ type: 'mc' } as BaseQuestion).template('q1'),
  getLogicFor({ type: 'truefalse' } as BaseQuestion).template('q2'),
] as unknown as BaseQuestion[]

async function setup(hitRate: number, simulated = 6) {
  const run = await TestRun.start({
    title: 'Test',
    questions,
    settings: resolveSettings({ speedPoints: false }),
    setup: { mode: 'single' },
    simulated,
    hitRate,
    pollMs: 500,
  })
  // Mitspieler treten bei
  await vi.advanceTimersByTimeAsync(10)
  const step = async () =>
    advance({
      backend: run.server.host,
      game: await run.game(),
      questions,
      logicFor: getLogicFor,
    })
  return { run, step }
}

const answersOf = (run: TestRun, index: number) => run.server.host.listAnswers(run.gameId, index, 1)

describe('Testmodus', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('simulierte Mitspieler treten bei und antworten mit der Trefferquote', async () => {
    const { run, step } = await setup(1)
    expect(await run.server.host.listPlayers(run.gameId)).toHaveLength(6)
    await step() // Frage 1
    await vi.advanceTimersByTimeAsync(30_000)
    await step() // geschlossen
    await step() // Auflösung
    const graded = await answersOf(run, 0)
    expect(graded).toHaveLength(6)
    expect(graded.every((a) => a.correctness === 1)).toBe(true)
    run.stop()
  })

  it('Teamspiel mit kurzer Kursliste: ein Name bleibt für das eigene Handy frei', async () => {
    const run = await TestRun.start({
      title: 'Test',
      questions,
      settings: resolveSettings({ teamAssignment: 'manual', nicknameMode: 'roster' }),
      setup: { mode: 'team', teams: [defaultTeam(0), defaultTeam(1)], codes: ['A', 'B', 'C'] },
      simulated: 12,
      hitRate: 1,
      pollMs: 500,
    })
    await vi.advanceTimersByTimeAsync(10)
    expect(await run.server.host.listPlayers(run.gameId)).toHaveLength(2)
    run.stop()
  })

  it('Trefferquote 0: alle falsch', async () => {
    const { run, step } = await setup(0)
    await step()
    await vi.advanceTimersByTimeAsync(30_000)
    await step()
    await step()
    const graded = await answersOf(run, 0)
    expect(graded.every((a) => a.correctness === 0)).toBe(true)
    run.stop()
  })

  it('Teamrunde: ohne Einigung korrigieren sich alle in Runde 2', async () => {
    const run = await TestRun.start({
      title: 'Test',
      questions,
      settings: resolveSettings({ teamRound: true, teamAssignment: 'random' }),
      setup: { mode: 'team', teams: [0, 1].map(defaultTeam) },
      simulated: 6,
      hitRate: 0,
      teamAgreement: 0,
      pollMs: 500,
    })
    await vi.advanceTimersByTimeAsync(10)
    const step = async () =>
      advance({
        backend: run.server.host,
        game: await run.game(),
        questions,
        logicFor: getLogicFor,
      })
    await step() // Runde 1
    await vi.advanceTimersByTimeAsync(30_000)
    expect((await step()).round).toBe(2) // automatisch Runde 2
    await vi.advanceTimersByTimeAsync(30_000)
    await step() // geschlossen
    await step() // Auflösung
    const r1 = await answersOf(run, 0)
    const r2 = await run.server.host.listAnswers(run.gameId, 0, 2)
    expect(r1).toHaveLength(6)
    expect(r1.every((a) => a.correctness === 0)).toBe(true)
    expect(r2).toHaveLength(6)
    expect(r2.every((a) => a.correctness === 1)).toBe(true)
    run.stop()
  })

  it('Zeit anhalten und fortsetzen', async () => {
    const { run, step } = await setup(1, 0)
    await step()
    const before = await run.game()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(run.pause()).toBe(true)
    expect(run.paused).toBe(true)
    expect((await run.game()).phaseEndsAt).toBeNull()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(run.resume()).toBe(true)
    const after = await run.game()
    // Restzeit bleibt (20 s), der Beginn rückt um die Pause nach
    expect(Date.parse(after.phaseEndsAt!) - Date.now()).toBe(20_000)
    expect(Date.parse(after.phaseStartedAt!) - Date.parse(before.phaseStartedAt!)).toBe(60_000)
    run.stop()
  })

  it('Springen: zu einer gespielten Frage zurück, alle antworten erneut', async () => {
    const { run, step } = await setup(1, 4)
    await step()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(await answersOf(run, 0)).toHaveLength(4)
    await run.jumpTo(1)
    expect((await run.game()).currentIndex).toBe(1)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(await answersOf(run, 1)).toHaveLength(4)
    await run.jumpTo(0)
    expect(await answersOf(run, 0)).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(await answersOf(run, 0)).toHaveLength(4)
    await expect(run.jumpTo(5)).rejects.toThrow()
    run.stop()
  })
})
