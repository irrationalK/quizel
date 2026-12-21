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
  const lena = page.getByRole('region', { name: 'Kind 1' })
  const tom = page.getByRole('region', { name: 'Kind 2' })
  const codes = await page.evaluate(() => (globalThis as unknown as E2E).__kruemelE2E.codes)

  await expect(teacher.getByRole('row', { name: /Lena M\./ })).toContainText('fehlt')

  // Lena: alles, Frage 2 erst im zweiten Versuch
  await redeem(lena, codes.lena.toLowerCase())
  await expect(lena.getByText(/offen · bis/)).toBeVisible()
  await lena.getByRole('button', { name: /Brüche/ }).click()
  await check(lena, /Richtig/)
  await expect(lena.getByText('Richtig!')).toBeVisible()
  await expect(lena.getByText('Gleichnamig: 3/6 ist mehr als 2/6.')).toBeVisible()
  await lena.getByRole('button', { name: 'Weiter' }).click()

  await check(lena, /zwei Sechstel/)
  await expect(lena.getByText('Leider falsch')).toBeVisible()
  await expect(lena.getByText('Nenner werden nicht addiert!')).toBeVisible()
  await expect(lena.getByText('Richtige Lösung')).toHaveCount(0)
  await lena.getByRole('button', { name: 'Zweiter Versuch' }).click()
  await check(lena, /drei Viertel/)
  await expect(lena.getByText('Richtig!')).toBeVisible()
  await expect(lena.getByText('Richtige Lösung')).toBeVisible()
  await lena.getByRole('button', { name: 'Weiter' }).click()

  await expect(lena.getByText('Erst gleichnamig machen, dann addieren.')).toBeVisible()
  await lena.getByRole('button', { name: 'Weiter' }).click()
  await lena
    .getByRole('button', { name: /sicher/ })
    .first()
    .click()
  await expect(lena.getByText('Danke für deine Antwort!')).toBeVisible()
  await lena.getByRole('button', { name: 'Weiter' }).click()
  await expect(lena.getByText('Geschafft!')).toBeVisible()
  await expect(lena.getByText('100 %')).toBeVisible()
  await expect(lena.getByText('2 von 2 Fragen richtig')).toBeVisible()
  await expect(lena.getByText(/In Versuch 2 verbessert/)).toBeVisible()

  // erledigte Hausaufgabe ansehen: alle Fragen, beide Versuche, Lösung
  await lena.getByRole('button', { name: 'Frage 2: richtig' }).click()
  await expect(lena.getByText('Frage 2 von 4')).toBeVisible()
  await expect(lena.getByText(/1\. Versuch: falsch/)).toBeVisible()
  await expect(lena.getByText('Richtige Lösung')).toBeVisible()
  await expect(lena.getByRole('button', { name: 'Prüfen' })).toHaveCount(0)
  await lena.getByRole('button', { name: 'Alle Fragen' }).click()
  await lena.getByRole('link', { name: 'Zu meinen Hausaufgaben' }).click()
  const done = lena.getByRole('region', { name: 'Erledigt' })
  await expect(done.getByRole('button', { name: /Brüche/ })).toContainText('✓ erledigt · 100 %')
  await expect(
    lena.getByRole('region', { name: 'Zu erledigen' }).getByRole('button', { name: /Brüche/ }),
  ).toHaveCount(0)

  // Tom: fängt an, macht nach der Frist weiter
  await redeem(tom, codes.tom)
  await tom.getByRole('button', { name: /Brüche/ }).click()
  await check(tom, /Falsch/)
  await tom.getByRole('button', { name: 'Zweiter Versuch' }).click()
  await check(tom, /Falsch/)
  await expect(tom.getByText('Richtige Lösung')).toBeVisible()

  await teacher.getByRole('button', { name: 'Übersicht aktualisieren' }).click()
  await expect(teacher.getByRole('row', { name: /Lena M\./ })).toContainText('erledigt')
  await expect(teacher.getByRole('row', { name: /Lena M\./ })).toContainText('100 %')
  await expect(teacher.getByRole('row', { name: /Tom K\./ })).toContainText('angefangen')
  await expect(teacher.getByText(/1 \/ 3 erledigt/)).toBeVisible()

  await page.evaluate(() => (globalThis as unknown as E2E).__kruemelE2E.advanceDays(3))
  await tom.getByRole('button', { name: 'Kind 2 neu laden' }).click()
  await expect(tom.getByText(/angefangen \(1\/4\) · Frist vorbei/)).toBeVisible()
  await tom.getByRole('button', { name: /Brüche/ }).click()
  await expect(tom.getByText(/zählt als verspätet/)).toBeVisible()
  await expect(tom.getByText('Frage 2 von 4')).toBeVisible()
  await check(tom, /drei Viertel/)
  await tom.getByRole('button', { name: 'Weiter' }).click()
  await tom.getByRole('button', { name: 'Weiter' }).click()
  await tom.getByRole('button', { name: /unsicher/ }).click()
  await tom.getByRole('button', { name: 'Weiter' }).click()
  await expect(tom.getByText('50 %')).toBeVisible()
  await expect(tom.getByText('⏰ verspätet abgegeben')).toBeVisible()

  await teacher.getByRole('button', { name: 'Übersicht aktualisieren' }).click()
  await expect(teacher.getByRole('row', { name: /Tom K\./ })).toContainText('verspätet')
  await expect(teacher.getByRole('row', { name: /Tom K\./ })).toContainText('50 %')
  await expect(teacher.getByRole('row', { name: /Ali B\./ })).toContainText('fehlt')
  await expect(teacher.getByText(/2 \/ 3 erledigt/)).toBeVisible()

  // Diagnose und Fragen-Statistik
  await expect(teacher.getByRole('heading', { name: 'Diagnose nach Themen' })).toBeVisible()
  await expect(
    teacher.getByText(/2 von 3 haben sie bearbeitet · 1\. Versuch 33\s% · gesamt 67\s%/),
  ).toBeVisible()
  await expect(teacher.getByText(/Häufigster Fehler \(1×\)/)).toBeVisible()
  const csv = page.waitForEvent('download')
  await teacher.getByRole('button', { name: 'CSV je Kind' }).click()
  expect((await csv).suggestedFilename()).toBe('brueche-7b-mathe-kinder.csv')

  // Jahresübersicht: stimmt mit der Einzelübersicht überein
  await teacher.getByRole('link', { name: '7b Mathe' }).click()
  await expect(teacher.getByRole('heading', { name: 'Jahresübersicht 7b Mathe' })).toBeVisible()
  const year = (name: string) => teacher.getByRole('row', { name: new RegExp(name) })
  await expect(year('Lena M.').getByLabel('erledigt, 100 %')).toBeVisible()
  await expect(year('Tom K.').getByLabel('verspätet, 50 %')).toBeVisible()
  await expect(year('Ali B.').getByLabel('fehlt')).toHaveCount(2)
  // ✓ ⏰ fehlt ⌀
  await expect(year('Lena M.').getByRole('cell').nth(0)).toHaveText('1')
  await expect(year('Lena M.').getByRole('cell').nth(2)).toHaveText('1')
  await expect(year('Lena M.').getByRole('cell').nth(3)).toHaveText(/50\s%/)
  await expect(year('Tom K.').getByRole('cell').nth(1)).toHaveText('1')
  await expect(year('Tom K.').getByRole('cell').nth(3)).toHaveText(/25\s%/)
  const yearCsv = page.waitForEvent('download')
  await teacher.getByRole('button', { name: 'CSV herunterladen' }).click()
  expect((await yearCsv).suggestedFilename()).toBe('jahresuebersicht-7b-mathe.csv')
})
