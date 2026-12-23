import { expect, test, type Locator } from '@playwright/test'

/**
 * Lernkrümel-Durchlauf (KRUEMEL.md 12): 2 Kinder lösen ihre Karte ein und bearbeiten eine Hausaufgabe
 * mit erstem und zweitem Versuch, eines verspätet → Übersicht der Lehrkraft stimmt.
 */
type E2E = { __kruemelE2E: { advanceDays(d: number): void; codes: Record<string, string> } }

async function redeem(child: Locator, code: string) {
  await child.getByLabel('Code deiner Karte').fill(code)
  await child.getByRole('button', { name: 'Anmelden' }).click()
  await expect(child.getByRole('heading', { name: 'Meine Hausaufgaben' })).toBeVisible()
}

async function check(child: Locator, option: RegExp) {
  await child.getByRole('button', { name: option }).click()
  await child.getByRole('button', { name: 'Prüfen' }).click()
}

test('Hausaufgabe von der Karte bis zur Übersicht der Lehrkraft', async ({ page }) => {
  await page.goto('/kruemel-e2e.html')
  const teacher = page.getByRole('region', { name: 'Lehrkraft' })
  const albert = page.getByRole('region', { name: 'Kind 1' })
  const carl = page.getByRole('region', { name: 'Kind 2' })
  const codes = await page.evaluate(() => (globalThis as unknown as E2E).__kruemelE2E.codes)

  await expect(teacher.getByRole('row', { name: /Albert E\./ })).toContainText('fehlt')

  // Albert: alles, Frage 2 erst im zweiten Versuch
  await redeem(albert, codes.albert.toLowerCase())
  await expect(albert.getByText(/offen · bis/)).toBeVisible()
  await albert.getByRole('button', { name: /Brüche/ }).click()
  await check(albert, /Richtig/)
  await expect(albert.getByText('Richtig!')).toBeVisible()
  await expect(albert.getByText('Gleichnamig: 3/6 ist mehr als 2/6.')).toBeVisible()
  await albert.getByRole('button', { name: 'Weiter' }).click()

  await check(albert, /zwei Sechstel/)
  await expect(albert.getByText('Leider falsch')).toBeVisible()
  await expect(albert.getByText('Nenner werden nicht addiert!')).toBeVisible()
  await expect(albert.getByText('Richtige Lösung')).toHaveCount(0)
  await albert.getByRole('button', { name: 'Zweiter Versuch' }).click()
  await check(albert, /drei Viertel/)
  await expect(albert.getByText('Richtig!')).toBeVisible()
  await expect(albert.getByText('Richtige Lösung')).toBeVisible()
  await albert.getByRole('button', { name: 'Weiter' }).click()

  await expect(albert.getByText('Erst gleichnamig machen, dann addieren.')).toBeVisible()
  await albert.getByRole('button', { name: 'Weiter' }).click()
  await albert
    .getByRole('button', { name: /sicher/ })
    .first()
    .click()
  await expect(albert.getByText('Danke für deine Antwort!')).toBeVisible()
  await albert.getByRole('button', { name: 'Weiter' }).click()
  await expect(albert.getByText('Geschafft!')).toBeVisible()
  await expect(albert.getByText('100 %')).toBeVisible()
  await expect(albert.getByText('2 von 2 Fragen richtig')).toBeVisible()
  await expect(albert.getByText(/In Versuch 2 verbessert/)).toBeVisible()

  // erledigte Hausaufgabe ansehen: alle Fragen, beide Versuche, Lösung
  await albert.getByRole('button', { name: 'Frage 2: richtig' }).click()
  await expect(albert.getByText('Frage 2 von 4')).toBeVisible()
  await expect(albert.getByText(/1\. Versuch: falsch/)).toBeVisible()
  await expect(albert.getByText('Richtige Lösung')).toBeVisible()
  await expect(albert.getByRole('button', { name: 'Prüfen' })).toHaveCount(0)
  await albert.getByRole('button', { name: 'Alle Fragen' }).click()
  await albert.getByRole('link', { name: 'Zu meinen Hausaufgaben' }).click()
  const done = albert.getByRole('region', { name: 'Erledigt' })
  await expect(done.getByRole('button', { name: /Brüche/ })).toContainText('✓ erledigt · 100 %')
  await expect(
    albert.getByRole('region', { name: 'Zu erledigen' }).getByRole('button', { name: /Brüche/ }),
  ).toHaveCount(0)

  // Carl: fängt an, macht nach der Frist weiter
  await redeem(carl, codes.carl)
  await carl.getByRole('button', { name: /Brüche/ }).click()
  await check(carl, /Falsch/)
  await carl.getByRole('button', { name: 'Zweiter Versuch' }).click()
  await check(carl, /Falsch/)
  await expect(carl.getByText('Richtige Lösung')).toBeVisible()
  // nur Lösung und eigene Antwort, keine Stimmenzahlen
  await expect(carl.getByText('deine Wahl')).toBeVisible()
  await expect(carl.getByText(/Stimmen/)).toHaveCount(0)

  await teacher.getByRole('button', { name: 'Übersicht aktualisieren' }).click()
  await expect(teacher.getByRole('row', { name: /Albert E\./ })).toContainText('erledigt')
  await expect(teacher.getByRole('row', { name: /Albert E\./ })).toContainText('100 %')
  await expect(teacher.getByRole('row', { name: /Carl G\./ })).toContainText('angefangen')
  await expect(teacher.getByText(/1 \/ 3 erledigt/)).toBeVisible()

  await page.evaluate(() => (globalThis as unknown as E2E).__kruemelE2E.advanceDays(3))
  await carl.getByRole('button', { name: 'Kind 2 neu laden' }).click()
  await expect(carl.getByText(/angefangen \(1\/4\) · Frist vorbei/)).toBeVisible()
  await carl.getByRole('button', { name: /Brüche/ }).click()
  await expect(carl.getByText(/zählt als verspätet/)).toBeVisible()
  await expect(carl.getByText('Frage 2 von 4')).toBeVisible()
  await check(carl, /drei Viertel/)
  await carl.getByRole('button', { name: 'Weiter' }).click()
  await carl.getByRole('button', { name: 'Weiter' }).click()
  await carl.getByRole('button', { name: /unsicher/ }).click()
  await carl.getByRole('button', { name: 'Weiter' }).click()
  await expect(carl.getByText('50 %')).toBeVisible()
  await expect(carl.getByText('⏰ verspätet abgegeben')).toBeVisible()

  await teacher.getByRole('button', { name: 'Übersicht aktualisieren' }).click()
  await expect(teacher.getByRole('row', { name: /Carl G\./ })).toContainText('verspätet')
  await expect(teacher.getByRole('row', { name: /Carl G\./ })).toContainText('50 %')
  await expect(teacher.getByRole('row', { name: /Alan T\./ })).toContainText('fehlt')
  await expect(teacher.getByText(/2 \/ 3 erledigt/)).toBeVisible()

  // Diagnose und Fragen-Statistik
  await teacher.getByText('Themen', { exact: true }).click()
  await expect(teacher.getByRole('heading', { name: 'Diagnose nach Themen' })).toBeVisible()
  await teacher.getByText('Fragen', { exact: true }).click()
  await expect(
    teacher.getByText(/2 von 3 haben sie bearbeitet · 1\. Versuch 33\s% · gesamt 67\s%/),
  ).toBeVisible()
  await expect(teacher.getByText(/Häufigster Fehler \(1×\)/)).toBeVisible()
  const csv = page.waitForEvent('download')
  await teacher.getByRole('button', { name: 'CSV herunterladen' }).click()
  await teacher.getByRole('menuitem', { name: 'CSV je Kind' }).click()
  expect((await csv).suggestedFilename()).toBe('brueche-7b-mathe-kinder.csv')

  // Jahresübersicht: stimmt mit der Einzelübersicht überein
  await teacher.getByRole('link', { name: '7b Mathe' }).click()
  await expect(teacher.getByRole('heading', { name: 'Jahresübersicht 7b Mathe' })).toBeVisible()
  const year = (name: string) => teacher.getByRole('row', { name: new RegExp(name) })
  await expect(year('Albert E.').getByLabel('erledigt, 100 %')).toBeVisible()
  await expect(year('Carl G.').getByLabel('verspätet, 50 %')).toBeVisible()
  await expect(year('Alan T.').getByLabel('fehlt')).toHaveCount(2)
  // ✓ ⏰ fehlt ⌀
  await expect(year('Albert E.').getByRole('cell').nth(0)).toHaveText('1')
  await expect(year('Albert E.').getByRole('cell').nth(2)).toHaveText('1')
  await expect(year('Albert E.').getByRole('cell').nth(3)).toHaveText(/50\s%/)
  await expect(year('Carl G.').getByRole('cell').nth(1)).toHaveText('1')
  await expect(year('Carl G.').getByRole('cell').nth(3)).toHaveText(/25\s%/)
  const yearCsv = page.waitForEvent('download')
  await teacher.getByRole('button', { name: 'CSV herunterladen' }).click()
  expect((await yearCsv).suggestedFilename()).toBe('jahresuebersicht-7b-mathe.csv')
})
