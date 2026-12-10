import { expect, test, type FrameLocator } from '@playwright/test'

/**
 * Teamrunde (CLAUDE.md 6.6): Beamer + 4 SuS in 2 Teams spielen ein kurzes Quiz mit
 * Teamrunde und Sicherheitsabfrage von der Lobby bis zum Podium.
 * Frage 1 ausführlich (Runde 1 allein, Übergang, Verteilung im Team, Runde 2, Auflösung),
 * die übrigen Fragen beendet die Lehrkraft jeweils per „Zeit beenden“.
 */

// Beamer und vier Handys nebeneinander
test.use({ viewport: { width: 2900, height: 900 } })

let host: FrameLocator

async function hostClick(name: string) {
  await host.getByRole('button', { name, exact: true }).click()
}

async function join(phone: FrameLocator, name: string, team: string) {
  await phone.getByRole('textbox').fill(name)
  await phone.getByRole('button', { name: team }).click()
  await phone.getByRole('button', { name: /Beitreten/ }).click()
  await expect(phone.getByText(`Du bist in Team ${team}`)).toBeVisible()
}

/** Antwortkachel über ihren Formeltext (KaTeX) */
async function option(phone: FrameLocator, text: string | RegExp) {
  await phone.getByRole('button').filter({ hasText: text }).click()
}

async function saved(phone: FrameLocator) {
  await expect(phone.getByRole('heading', { name: 'Antwort gespeichert' })).toBeVisible()
}

async function confirm(phone: FrameLocator) {
  await phone.getByRole('button', { name: 'Bestätigen' }).click()
  await saved(phone)
}

/** Runde 1 und Runde 2 jeweils von der Lehrkraft beenden, dann auflösen */
async function skipQuestion(last: boolean) {
  await expect(host.getByText('Runde 1 – jede*r für sich')).toBeVisible()
  await hostClick('Zeit beenden')
  await expect(host.getByText('Runde 2 – besprecht euch im Team')).toBeVisible({ timeout: 15_000 })
  await hostClick('Zeit beenden')
  await hostClick('Auflösen')
  await hostClick(last ? 'Zum Podium' : 'Nächste Frage')
}

test('Teamrunde: 2 Teams à 2 von der Lobby bis zum Podium', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))

  const settings = encodeURIComponent(
    JSON.stringify({ teamAssignment: 'choose', teamRound: true, confidence: 'ask' }),
  )
  await page.goto(`e2e.html?quiz=grundversion&teams=2&phones=4&settings=${settings}`)
  host = page.frameLocator('#host')
  const [anna, ben, cem, dana] = [1, 2, 3, 4].map((i) => page.frameLocator(`#phone${i}`))

  // Lobby: Anna und Ben bei den Füchsen, Cem und Dana bei den Walen
  await join(anna, 'Anna', 'Füchse')
  await join(ben, 'Ben', 'Füchse')
  await join(cem, 'Cem', 'Wale')
  await join(dana, 'Dana', 'Wale')
  await expect(host.getByText('4 sind dabei')).toBeVisible()
  await hostClick('Start')

  // --- Frage 1, Runde 1: allein ------------------------------------------------
  await expect(host.getByText('Runde 1 – jede*r für sich')).toBeVisible()
  await expect(anna.getByText('Runde 1 · allein · zählt für deine Übersicht')).toBeVisible()
  await option(anna, '−∞')
  await saved(anna)
  // Sicherheitsabfrage nur in Runde 1
  await anna.getByRole('button', { name: 'sicher', exact: true }).click()
  await option(ben, '+∞')
  await saved(ben)
  await ben.getByRole('button', { name: 'sicher', exact: true }).click()
  await option(cem, '+∞')
  // Dana antwortet als Letzte: danach geht es sofort weiter
  await option(dana, /→\s*0/)

  // alle haben geantwortet: Übergang ohne Klick
  await expect(host.getByText('Jetzt im Team!')).toBeVisible()
  await expect(anna.getByText('Jetzt im Team!')).toBeVisible()

  // --- Runde 2: im Team, Verteilung nur des eigenen Teams -------------------------
  await expect(host.getByText('Runde 2 – besprecht euch im Team')).toBeVisible({ timeout: 10_000 })
  const counters = host.getByRole('list', { name: 'Antworten je Team' })
  await expect(counters.getByRole('listitem')).toHaveCount(2)
  await expect(counters).toContainText('0 / 2')

  await expect(ben.getByText('Runde 2 · im Team · zählt für euer Team')).toBeVisible()
  await expect(ben.getByText('Ihr habt 2 verschiedene Antworten.')).toBeVisible()
  await expect(ben.getByLabel('1 aus deinem Team')).toHaveCount(2)
  await expect(cem.getByText('Ihr habt 2 verschiedene Antworten.')).toBeVisible()
  // Wale: niemand hat −∞ gewählt
  await expect(cem.getByLabel('0 aus deinem Team')).toHaveCount(1)

  // Anna bestätigt ihre vorausgewählte Antwort, Ben wechselt zu ihr
  await confirm(anna)
  await expect(counters).toContainText('1 / 2')
  await option(ben, '−∞')
  await confirm(ben)
  // Wale einigen sich auf +∞ (falsch); Cem vergisst „Bestätigen“ – seine Vorauswahl zählt
  await option(dana, '+∞')
  await confirm(dana)
  await expect(counters).toContainText('1 / 2')

  // Lehrkraft beendet Runde 2; Auflösung mit Runde 1 und Runde 2 nebeneinander
  await hostClick('Zeit beenden')
  await hostClick('Auflösen')
  await expect(host.getByText(/Runde 1 · allein – 25\s*% richtig/)).toBeVisible()
  await expect(host.getByText(/Runde 2 · im Team – 50\s*% richtig/)).toBeVisible()
  await expect(ben.getByText('Runde 1 (für dich)')).toBeVisible()
  await expect(ben.getByText('Runde 2 (fürs Team)')).toBeVisible()
  // Rückmeldung zur falschen Wahl aus Runde 1
  await expect(ben.getByText('Achte auf das Vorzeichen des Leitkoeffizienten.')).toBeVisible()
  // nicht abgeschickt: letzter Stand (Vorauswahl) wurde gewertet
  await expect(
    cem.getByText('Nicht abgeschickt – dein letzter Stand wurde gewertet.'),
  ).toBeVisible()
  await expect(ben.getByText(/dein letzter Stand/)).toHaveCount(0)
  await hostClick('Nächste Frage')

  // --- übrige Fragen: Lehrkraft beendet jeweils beide Runden ----------------------
  for (let i = 2; i <= 5; i++) await skipQuestion(i === 5)

  // Podium: Füchse vorn (nur Runde 2 bringt Punkte)
  await expect(host.getByText('Podium')).toBeVisible()
  await expect(host.getByText('Füchse').first()).toBeVisible({ timeout: 15_000 })
  await expect(ben.getByText('In Runde 2 verbessert')).toBeVisible()
  await expect(ben.getByText('falsch, aber sicher')).toBeVisible()
  await expect(anna.getByText('In Runde 2 verbessert')).toHaveCount(0)

  expect(errors).toEqual([])
})
