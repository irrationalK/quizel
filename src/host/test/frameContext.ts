import type { TestContext } from './testRun'

/** Unter diesem Namen legt die Testseite das laufende Spiel für ihre Rahmen ab */
export const TEST_CONTEXT_KEY = '__quizelTest'

export type TestFrameWindow = Window & { [TEST_CONTEXT_KEY]?: TestContext }

/** Adresse eines Rahmens (Beamer oder Handy) */
export function frameUrl(role: 'host' | 'player', key: string) {
  return `${import.meta.env.BASE_URL}testmode.html?role=${role}&k=${encodeURIComponent(key)}`
}
