import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { GameRow, PlayerRow } from '../../core/backend'
import { resolveSettings } from '../../core/settings'
import type { Leaderboard } from '../../core/types'
import { FinishedPlay, RankPlay } from '../../player/play/PhaseViews'
import { FinishedStage, LeaderboardStage } from './PhaseViews'

const board: Leaderboard = {
  top: [],
  ranks: { p1: 3, p2: 1 },
  playerCount: 8,
  final: true,
  questionTags: [],
  teams: [
    { teamId: 'b', rank: 1, name: 'Wale', color: 'blue', icon: 'whale', score: 900, size: 2 },
    { teamId: 'a', rank: 2, name: 'Füchse', color: 'red', icon: 'fox', score: 700, size: 2 },
    { teamId: 'c', rank: 3, name: 'Küken', color: 'yellow', icon: 'chick', score: 650, size: 2 },
    { teamId: 'd', rank: 4, name: 'Frösche', color: 'green', icon: 'frog', score: 10, size: 2 },
  ],
}

const game = (status: GameRow['status'], anonymity: 'off' | 'full' = 'off'): GameRow => ({
  id: 'g',
  pin: '123456',
  quizId: 'q',
  quizTitle: 'Quiz',
  mode: 'team',
  settings: { anonymity, scoring: true },
  status,
  currentIndex: 0,
  round: 1,
  questionCount: 1,
  publicQuestion: null,
  reveal: null,
  distribution: null,
  leaderboard: board,
  phaseStartedAt: null,
  phaseEndsAt: null,
  createdAt: '',
})

const me = (teamId: string | null): PlayerRow => ({
  id: 'p1',
  gameId: 'g',
  nickname: 'AB',
  avatar: 'fox',
  teamId,
  score: 820,
  kicked: false,
  joinedAt: '',
})

describe('Team-Rangliste am Beamer', () => {
  it('zeigt alle Teams mit Platz und Punkten, auch bei voller Anonymität', () => {
    const settings = resolveSettings({ anonymity: 'full', scoring: true })
    render(<LeaderboardStage board={board} settings={settings} />)
    const list = screen.getByRole('list', { name: 'Team-Rangliste' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(4)
    expect(rows[0].textContent).toContain('1.')
    expect(rows[0].textContent).toContain('Wale')
    expect(rows[0].textContent).toContain('900')
    expect(screen.getByText('⌀ = Durchschnitt der Punkte im Team')).toBeTruthy()
  })

  it('Podium mit den ersten drei Teams, darunter die übrigen', () => {
    const settings = resolveSettings({ scoring: true })
    render(<FinishedStage game={game('finished')} settings={settings} questions={[]} />)
    expect(screen.getByRole('heading', { name: 'Podium' })).toBeTruthy()
    expect(screen.getByText('Wale')).toBeTruthy()
    expect(screen.getByText('650 Punkte ⌀')).toBeTruthy()
    const rest = screen.getByRole('list', { name: 'Weitere Plätze' })
    expect(rest.textContent).toContain('Frösche')
  })

  it('Gleichstand: gleiche Punkte stehen auf demselben Platz, danach kein Platz übersprungen', () => {
    const settings = resolveSettings({ scoring: true })
    const tied: Leaderboard = {
      ...board,
      teams: [
        { teamId: 'b', rank: 1, name: 'Wale', color: 'blue', icon: 'whale', score: 900, size: 2 },
        { teamId: 'a', rank: 1, name: 'Füchse', color: 'red', icon: 'fox', score: 900, size: 2 },
        {
          teamId: 'c',
          rank: 2,
          name: 'Küken',
          color: 'yellow',
          icon: 'chick',
          score: 650,
          size: 2,
        },
        { teamId: 'd', rank: 3, name: 'Frösche', color: 'green', icon: 'frog', score: 10, size: 2 },
      ],
    }
    const { container } = render(
      <FinishedStage
        game={{ ...game('finished'), leaderboard: tied }}
        settings={settings}
        questions={[]}
      />,
    )
    const steps = [...container.querySelectorAll('[style*="--delay"]')].filter((el) =>
      el.textContent?.match(/^(Wale|Füchse|Küken|Frösche)/),
    )
    const first = steps.find((el) => el.textContent?.includes('Wale'))!
    expect(first.textContent).toContain('Füchse')
    expect(first.textContent).toContain('je 900 Punkte ⌀')
    expect(first.textContent?.endsWith('1')).toBe(true)
    const second = steps.find((el) => el.textContent?.includes('Küken'))!
    expect(second.textContent?.endsWith('2')).toBe(true)
    const third = steps.find((el) => el.textContent?.includes('Frösche'))!
    expect(third.textContent?.endsWith('3')).toBe(true)
    expect(screen.queryByRole('list', { name: 'Weitere Plätze' })).toBeNull()
  })

  it('ohne Punkte kein Podium', () => {
    const settings = resolveSettings({ scoring: false })
    render(<FinishedStage game={game('finished')} settings={settings} questions={[]} />)
    expect(screen.queryByRole('heading', { name: 'Podium' })).toBeNull()
    expect(screen.getByText('Das Quiz ist beendet')).toBeTruthy()
  })
})

describe('Team-Platz am Handy', () => {
  it('Zwischenstand: Platz des eigenen Teams und eigene Platzierung', () => {
    render(<RankPlay game={game('leaderboard')} me={me('a')} />)
    expect(screen.getByText('Füchse')).toBeTruthy()
    expect(screen.getByText(/Platz 2/).textContent).toBe('Platz 2 von 4')
    expect(screen.getByText(/Du: Platz 3/).textContent).toBe('Du: Platz 3 von 8')
    expect(screen.getByText('700 Punkte')).toBeTruthy()
  })

  it('ohne Team: Hinweis', () => {
    render(<RankPlay game={game('leaderboard')} me={me(null)} />)
    expect(screen.getByText('Du bist in keinem Team und sammelst keine Teampunkte.')).toBeTruthy()
  })

  it('am Ende: Team-Platz', () => {
    render(
      <FinishedPlay
        game={game('finished')}
        me={me('c')}
        answers={[]}
        settings={resolveSettings({ scoring: true })}
      />,
    )
    expect(screen.getByText('Küken')).toBeTruthy()
    const texts = screen.getAllByText(/Platz 3/).map((el) => el.textContent)
    expect(texts).toEqual(['Platz 3 von 4', 'Du: Platz 3 von 8'])
  })
})
