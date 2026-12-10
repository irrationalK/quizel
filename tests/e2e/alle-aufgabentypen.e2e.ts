import { expect, test, type FrameLocator, type Page } from '@playwright/test'

/**
 * Beamer + 3 SuS spielen das Quiz „Alle Aufgabentypen“ (11 Typen) von der Lobby bis zum Podium.
 * Anna antwortet immer richtig, Ben teilweise bzw. falsch, Cem nur bei manchen Fragen.
 */

type Result = 'correct' | 'partial' | 'wrong'

/** Schlüssel, die vor der Auflösung nie auf SuS-Geräten landen dürfen */
const SECRET_KEYS = [
  'correct',
  'solution',
  'targets',
  'errorLine',
  'category',
  'feedback',
  'feedbackWrong',
  'explanation',
  'tolerance',
  'pairs',
]

let page: Page
let host: FrameLocator
let anna: FrameLocator
let ben: FrameLocator
let cem: FrameLocator

async function join(phone: FrameLocator, name: string) {
  await phone.getByRole('textbox').fill(name)
  await phone.getByRole('button', { name: /Beitreten/ }).click()
  await expect(phone.getByText(/Schau zum Beamer|Du bist dabei|Warte/).first()).toBeVisible()
}

/** Hauptbutton am Beamer */
async function hostClick(name: string | RegExp) {
  await host.getByRole('button', { name, exact: typeof name === 'string' }).click()
}

/** öffentliche Frage aus dem Spielserver – darf keine Lösung enthalten */
async function expectNoSolutionLeaked() {
  const keys = await page.evaluate(async () => {
    type Ctx = {
      server: { host: { getGame(id: string): Promise<{ publicQuestion: unknown }> } }
      gameId: string
    }
    const ctx = (globalThis as unknown as { __quizelE2E: Ctx }).__quizelE2E
    const g = await ctx.server.host.getGame(ctx.gameId)
    const found = new Set<string>()
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk)
      else if (v && typeof v === 'object')
        for (const [k, x] of Object.entries(v)) {
          found.add(k)
          walk(x)
        }
    }
    walk(g.publicQuestion)
    return [...found]
  })
  expect(keys.filter((k) => SECRET_KEYS.includes(k))).toEqual([])
}

async function saved(phone: FrameLocator) {
  await expect(phone.getByRole('heading', { name: 'Antwort gespeichert' })).toBeVisible()
}

async function expectResult(phone: FrameLocator, result: Result | 'none') {
  if (result === 'none') {
    await expect(phone.getByText('Keine Antwort abgegeben')).toBeVisible()
  } else {
    await expect(phone.locator('[data-result]')).toHaveAttribute('data-result', result)
  }
}

/** Frage starten: Prompt am Beamer, Lösung nicht öffentlich */
async function questionShown(prompt: string) {
  await expect(host.getByText(prompt, { exact: false }).first()).toBeVisible()
  await expectNoSolutionLeaked()
}

/** Auflösen (Frage schließt automatisch, wenn alle geantwortet haben – sonst Zeit beenden) */
async function resolve(allAnswered: boolean) {
  if (!allAnswered) await hostClick('Zeit beenden')
  await hostClick('Auflösen')
}

/** Zwischenstand, dann nächste Frage – nach der letzten Frage direkt zum Podium */
async function next(last = false) {
  if (last) return hostClick('Zum Podium')
  await hostClick('Rangliste')
  await expect(host.getByText('Zwischenstand')).toBeVisible()
  await hostClick('Nächste Frage')
}

// --- Antworten je Aufgabentyp -------------------------------------------------

async function tapOption(phone: FrameLocator, text: string) {
  await phone.getByRole('button', { name: new RegExp(text) }).click()
}

async function sortOrder(phone: FrameLocator, wanted: string[]) {
  const rows = phone.getByRole('listitem')
  for (let target = 0; target < wanted.length; target++) {
    const texts = await rows.allTextContents()
    let from = texts.findIndex((t) => t.includes(wanted[target]))
    while (from > target) {
      await rows
        .nth(from)
        .getByRole('button', { name: /nach oben/ })
        .click()
      from--
    }
  }
  await phone.getByRole('button', { name: 'Abgeben' }).click()
}

async function pinPoints(phone: FrameLocator, points: [number, number][]) {
  const board = phone.getByRole('application', { name: /Brett zum Anpinnen/ })
  await expect(board).toBeVisible()
  const box = (await board.boundingBox())!
  // Viewport der Pin-Frage: [-3, 3, -2, 4]
  for (const [x, y] of points) {
    const u = (x + 3) / 6
    const v = (4 - y) / 6
    await board.click({ position: { x: u * box.width, y: v * box.height } })
  }
  await expect(phone.getByTestId('pin')).toHaveCount(points.length)
  await phone.getByRole('button', { name: 'Abgeben' }).click()
}

async function enterNumbers(phone: FrameLocator, values: string[]) {
  for (let i = 0; i < values.length; i++) {
    await phone.locator(`#number-field-${i}`).fill(values[i])
  }
  await phone.getByRole('button', { name: 'Abgeben' }).click()
}

async function matchPairs(phone: FrameLocator, pairs: [number, string][]) {
  const right = phone.getByRole('list', { name: 'Rechte Spalte' })
  for (const [left, text] of pairs) {
    await phone.getByRole('button', { name: `Links ${left}` }).click()
    await right.getByRole('button').filter({ hasText: text }).click()
  }
  await phone.getByRole('button', { name: /^Abgeben/ }).click()
}

async function categorize(phone: FrameLocator, assignment: [string, string][]) {
  for (const [item, category] of assignment) {
    await phone.getByRole('button', { name: item, exact: true }).click()
    await phone.getByRole('button', { name: new RegExp(`^${category}`) }).click()
  }
  await phone.getByRole('button', { name: /^Abgeben/ }).click()
}

async function slide(phone: FrameLocator, value: string) {
  await phone.getByRole('slider').fill(value)
  await phone.getByRole('button', { name: 'Abgeben' }).click()
}

async function findError(phone: FrameLocator, line: number) {
  await phone.getByRole('button', { name: `Zeile ${line}` }).click()
  await phone.getByRole('button', { name: 'Abgeben' }).click()
}

// -----------------------------------------------------------------------------

test('Beamer und 3 SuS spielen alle 11 Aufgabentypen bis zum Podium', async ({ page: p }) => {
  page = p
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  // Zwischenstand nach jeder Frage ausdrücklich (Standard ist „nur am Ende“)
  const settings = encodeURIComponent(JSON.stringify({ showLeaderboard: 'every' }))
  await page.goto(`e2e.html?settings=${settings}`)
  host = page.frameLocator('#host')
  anna = page.frameLocator('#phone1')
  ben = page.frameLocator('#phone2')
  cem = page.frameLocator('#phone3')

  // Lobby
  await expect(host.getByText('Warte auf Mitspielende …')).toBeVisible()
  await join(anna, 'Anna')
  await join(ben, 'Ben')
  await join(cem, 'Cem')
  await expect(host.getByText('3 sind dabei')).toBeVisible()
  await hostClick('Start')

  // 1 Infofolie – keine Antwort, direkt weiter
  await questionShown('Gleich kommen elf Aufgaben')
  await expect(anna.getByText(/Schau zum Beamer/)).toBeVisible()
  await hostClick('Weiter')

  // 2 Multiple Choice
  await questionShown('für')
  await tapOption(anna, 'fällt unter alle Grenzen')
  await tapOption(ben, 'wächst über alle Grenzen')
  await tapOption(cem, 'fällt unter alle Grenzen')
  await resolve(true)
  await expect(host.getByText('67 % richtig')).toBeVisible()
  await expectResult(anna, 'correct')
  await expectResult(ben, 'wrong')
  // Rückmeldung zur gewählten falschen Option
  await expect(ben.getByText('Achte auf das Vorzeichen des Leitkoeffizienten.')).toBeVisible()
  await expect(ben.getByText('✗ deine Wahl')).toBeVisible()
  await expect(anna.getByText('✓ deine Wahl')).toBeVisible()
  await next()

  // 3 Richtig oder falsch
  await questionShown('Jede Funktion 3. Grades')
  await tapOption(anna, 'Falsch')
  await tapOption(ben, 'Falsch')
  await tapOption(cem, 'Richtig')
  await resolve(true)
  await expectResult(anna, 'correct')
  await expectResult(cem, 'wrong')
  await next()

  // 4 Reihenfolge (Teilpunkte)
  const steps = [
    'Ansatz f(x) = 0 aufschreiben',
    'x ausklammern',
    'Satz vom Nullprodukt anwenden',
    'Nullstellen angeben',
  ]
  await questionShown('in die richtige Reihenfolge')
  await sortOrder(anna, steps)
  await saved(anna)
  await sortOrder(ben, [steps[0], steps[1], steps[3], steps[2]])
  await resolve(false)
  await expectResult(anna, 'correct')
  await expectResult(ben, 'partial')
  await expectResult(cem, 'none')
  await next()

  // 5 Anpinnen
  await questionShown('Setze alle Extrempunkte')
  await pinPoints(anna, [
    [-1, -1],
    [0, 0],
    [1, -1],
  ])
  await pinPoints(ben, [
    [-1, -1],
    [1, -1],
  ])
  await resolve(false)
  await expectResult(anna, 'correct')
  await expectResult(ben, 'partial')
  await next()

  // 6 Zahleneingabe (Reihenfolge egal, Unicode-Minus)
  await questionShown('Berechne alle Nullstellen')
  await enterNumbers(anna, ['2', '−2', '0'])
  await enterNumbers(ben, ['-2', '2', '4'])
  await enterNumbers(cem, ['1', '2', '3'])
  await resolve(true)
  await expectResult(anna, 'correct')
  await expectResult(ben, 'partial')
  await expectResult(cem, 'partial')
  await next()

  // 7 Zuordnen
  await questionShown('Ordne jedem Term')
  await matchPairs(anna, [
    [1, 'gegen plus unendlich'],
    [2, 'gegen minus unendlich'],
    [3, 'gegen null'],
  ])
  await matchPairs(ben, [
    [1, 'gegen plus unendlich'],
    [2, 'gegen null'],
    [3, 'gegen minus unendlich'],
  ])
  await resolve(false)
  await expectResult(anna, 'correct')
  await expectResult(ben, 'partial')
  await next()

  // 8 Kategorien
  await questionShown('Sortiere die Funktionen')
  await categorize(anna, [
    ['$x^4 - 3x^2$', 'achsensymmetrisch'],
    ['$x^3 + x$', 'punktsymmetrisch'],
    ['$-2x^5$', 'punktsymmetrisch'],
    ['$x^2 + 1$', 'achsensymmetrisch'],
  ])
  await categorize(ben, [
    ['$x^4 - 3x^2$', 'achsensymmetrisch'],
    ['$x^3 + x$', 'punktsymmetrisch'],
    ['$-2x^5$', 'punktsymmetrisch'],
    ['$x^2 + 1$', 'punktsymmetrisch'],
  ])
  await resolve(false)
  await expectResult(anna, 'correct')
  await expectResult(ben, 'partial')
  await next()

  // 9 Schieberegler (Teilpunkte bis zur doppelten Toleranz)
  await questionShown('Stelle')
  await slide(anna, '0.5')
  await slide(ben, '0.8')
  await slide(cem, '-1.5')
  await resolve(true)
  await expectResult(anna, 'correct')
  await expectResult(ben, 'partial')
  await expectResult(cem, 'wrong')
  await next()

  // 10 Fehler finden
  await questionShown('In welcher Zeile')
  await findError(anna, 2)
  await findError(ben, 3)
  await resolve(false)
  await expectResult(anna, 'correct')
  await expectResult(ben, 'wrong')
  await expect(ben.getByText('Diese Umformung ist richtig – der Fehler liegt davor.')).toBeVisible()
  await next()

  // 11 Umfrage – keine richtige Antwort
  await questionShown('Wie sicher fühlst du dich')
  await tapOption(anna, 'sehr sicher')
  await tapOption(ben, 'eher sicher')
  await tapOption(cem, 'eher sicher')
  await resolve(true)
  await expect(anna.getByText('Danke für deine Antwort!')).toBeVisible()
  await next(true)

  // Podium: Anna vorn
  await expect(host.getByText('Podium')).toBeVisible()
  await expect(host.getByText('Anna').first()).toBeVisible({ timeout: 15_000 })
  await expect(anna.getByText(/Platz 1/)).toBeVisible()
  await expect(cem.getByText(/Platz 3/)).toBeVisible()

  expect(errors).toEqual([])
})
