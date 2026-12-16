# Quizel

Live-Quiz für den Matheunterricht: Lehrkraft am Beamer, Schülerinnen und Schüler per QR-Code am Smartphone.
Die verbindliche Spezifikation steht in [`CLAUDE.md`](./CLAUDE.md).

## Entwicklung

```bash
npm install
cp .env.example .env.local   # Supabase-URL und anon-Schlüssel eintragen
npm run dev
```

| Befehl              | Zweck                          |
| ------------------- | ------------------------------ |
| `npm run dev`       | Entwicklungsserver             |
| `npm test`          | Unit-Tests (vitest)            |
| `npm run test:e2e`  | Durchlauf-Test (Playwright)    |
| `npm run lint`      | Lint (oxlint)                  |
| `npm run format`    | Formatieren (Prettier)         |
| `npm run typecheck` | TypeScript prüfen              |
| `npm run build`     | Produktions-Build nach `dist/` |

Der Style-Guide mit allen Grundkomponenten liegt unter `#/styleguide`.

## Supabase

Projekt in der Region **Frankfurt (eu-central-1)**. Im Frontend nur die öffentliche URL und der
anon-/publishable-Schlüssel – **nie** der `service_role`-/secret-Schlüssel.

### Einrichtung (einmalig)

1. **Authentication → Sign In / Providers**
   - „Allow new users to sign up“: **an** (Supabase zählt anonyme Anmeldungen als Registrierung)
   - „Allow anonymous sign-ins“: **an** (für SuS)
   - Provider „Email“: an, „Confirm email“: **an**
2. **Authentication → Users → Add user → Create new user**: Konto der Lehrkraft anlegen
   („Auto Confirm User“ anhaken) und anschließend im SQL-Editor **freischalten**:

   ```sql
   insert into private.teachers (user_id, note)
   select id, email from auth.users where email = 'lehrkraft@example.org';
   ```

   Ausführliche Anleitung (inkl. Bild-Upload, Prüfen, Entfernen):
   [`docs/lehrkraft-hinzufuegen.md`](docs/lehrkraft-hinzufuegen.md).

   Nur freigeschaltete Konten gelten als Lehrkraft. Selbst registrierte Konten ohne gültigen
   Einladungscode sehen „Nicht freigeschaltet“ und können weder Quizze noch Spiele anlegen.

   **Registrieren mit Einladungscode** (`#/login/registrieren`, Button „Registrieren“ auf der
   Anmeldeseite): Wer sich mit einem gültigen Code registriert, ist nach dem Bestätigen der
   E-Mail-Adresse automatisch freigeschaltet. Codes legst du im SQL-Editor an (mindestens
   8 Zeichen, Groß-/Kleinschreibung egal; am besten zufällig, damit niemand ihn errät):

   ```sql
   insert into private.invite_codes (code, note) values ('Mathe-Kollegium-7Q4K', 'Fachschaft');
   -- optional: höchstens 10 Registrierungen, gültig bis Ende Januar
   insert into private.invite_codes (code, max_uses, expires_at)
   values ('Referendare-2027-X9', 10, '2027-01-31');
   -- Übersicht und abschalten
   select code, note, uses, max_uses, expires_at, active from private.invite_codes;
   update private.invite_codes set active = false where code = 'Mathe-Kollegium-7Q4K';
   ```

   **E-Mail-Versand:** Der eingebaute Versand von Supabase schickt nur an Adressen von
   Mitgliedern des Supabase-Teams und nur wenige Mails pro Stunde. Damit Kolleginnen und
   Kollegen die Bestätigungs-Mail bekommen, unter **Authentication → Emails → SMTP Settings**
   einen eigenen SMTP-Server eintragen (z. B. das Schul-Postfach oder einen Mail-Anbieter mit
   Server in der EU).

   **E-Mail-Adresse ändern:** Lehrkräfte können ihre Adresse unter „Konto“ (`#/host/konto`)
   selbst ändern. Supabase schickt dann Bestätigungslinks an die alte und an die neue Adresse
   („Secure email change“ unter Authentication → Sign In / Providers → Email, Standard: an);
   erst wenn beide geöffnet wurden, gilt die neue Adresse. Braucht ebenfalls den eigenen SMTP-Server.

3. **Authentication → URL Configuration**
   - Site URL: `https://irrationalk.github.io/quizel/`
   - Redirect URLs: `https://irrationalk.github.io/quizel/` (für lokale Entwicklung zusätzlich
     `http://localhost:5173/quizel/`)
4. **Migrationen einspielen**: alle Dateien aus `supabase/migrations/` in Reihenfolge der Dateinamen,
   die noch nicht eingespielt sind (SQL-Editor oder `supabase db push`). Bestehende Migrationen
   werden nie geändert, nur neue ergänzt.
5. **Authentication → Rate Limits**: „Rate limit for anonymous users“ (Standard 30 pro Stunde
   und IP-Adresse) auf z. B. **300** erhöhen. Im Schul-WLAN teilen sich meist alle Handys eine
   IP-Adresse – sonst scheitert der Beitritt ab dem 31. Gerät (auch beim Simulationsskript).

6. **Bild-Upload freischalten** (vorerst nur einzelne Lehrkräfte, Free-Plan: 1 GB Speicher).
   Die Migration `…_image_upload.sql` legt den öffentlichen Bucket `quiz-images` an
   (höchstens 2 MB je Datei, nur JPEG/PNG/WebP). Freischalten im SQL-Editor:

   ```sql
   update private.teachers set can_upload_images = true
   where user_id = (select id from auth.users where email = 'lehrkraft@example.org');
   ```

   Bilder werden im Browser auf höchstens 1600 px verkleinert und als WebP gespeichert. In der
   Bibliothek zeigt „Speicher für Bilder“ den Verbrauch; „Nicht verwendete Bilder löschen“
   entfernt eigene Bilder, die in keinem Quiz mehr vorkommen.

7. **Pausieren verhindern**: Free-Projekte werden nach einer Woche ohne Aktivität pausiert. Der
   Workflow „Supabase wach halten“ fragt alle 3 Tage `server_now()` ab (nutzt die Variablen
   `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY`). GitHub schaltet geplante Workflows ab,
   wenn 60 Tage lang nichts im Repository passiert – dann unter Actions wieder aktivieren.

### Tests

| Befehl                                          | Zweck                                                                                                                                                                       |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run test:db`                               | Migrationen in eine lokale Postgres-Testdatenbank einspielen und RLS-/RPC-Tests ausführen (`DATABASE_URL`, Standard `postgres://postgres:postgres@localhost:5432/postgres`) |
| `npm run test:rls`                              | Echtes Supabase-Projekt als anonyme SuS prüfen (liest `.env.local`). Alternativ in GitHub: Actions → „RLS-Prüfung (Supabase-Projekt)“ → Run workflow                        |
| `npm run simulate -- --pin 123456 --players 30` | Lasttest: simulierte SuS treten einem Spiel bei und antworten zufällig; am Ende Prüfung von Antworten und Punkten (siehe unten)                                             |

### Lasttest mit simulierten Spielern

1. Am Beamer ein Spiel erstellen und in der Lobby warten lassen.
2. In GitHub: Actions → „Lasttest (simulierte Spieler)“ → Run workflow → PIN eintragen
   (oder lokal `npm run simulate -- --pin 123456 --players 30`, liest `.env.local`).
3. Sobald „30 sind dabei“ am Beamer steht, das Quiz normal durchspielen.
   Die simulierten SuS antworten zufällig innerhalb von 80 % der Zeit.
4. Nach dem Podium erscheint im Protokoll das Ergebnis: angenommene Antworten je Frage
   (mit dem Zähler am Beamer vergleichen) und eine Prüfung der Punkte jedes Spielers.
   Grün = keine Fehler.

**Teamspiele** gehen genauso: Bei „SuS wählen“ nimmt jeder Simulierte ein zufälliges Team,
bei einer Team-Liste das nächste freie Kürzel (die Liste braucht mindestens so viele Kürzel wie
Spieler). Für die Fertig-Prüfung von Etappe 5: Team-Liste mit 4 Teams à 6 Kürzeln anlegen,
Spiel mit Zuteilung „Team-Liste“ erstellen und mit `--players 24` simulieren. Am Ende stehen im
Protokoll die Teams mit ihrer Größe; geprüft wird zusätzlich, dass die Teampunkte der
Datenbank zur Team-Rangliste am Beamer passen.

**Teamrunde:** Ist sie im Spiel eingeschaltet, antworten die Simulierten in Runde 1 zufällig und
schließen sich in Runde 2 mit der Wahrscheinlichkeit `--team-agreement` (Standard 0,6) der
Mehrheit ihres Teams an, sonst antworten sie erneut zufällig. Dabei liest jeder Simulierte die
Verteilung seines Teams und prüft sie gegen die bekannten Antworten der Teammitglieder. Für die
Prüfung: 4 Teams à 6 mit Team-Liste, Teamrunde an, `--players 24`.

Jeder Lauf meldet bis zu 30 anonyme Konten an – Rate Limit beachten (siehe oben).
Lokal werden die Sitzungen in `.simulate-sessions.json` gemerkt und wiederverwendet.

## Bedienung (kurz)

1. Als Lehrkraft unter `#/login` anmelden → Bibliothek (`#/host`).
2. Quiz importieren: JSON-Datei im Quizel-Format auswählen oder einfügen
   (Beispiele: `quizzes/examples/grundversion-mc-truefalse.json`, `ganzrationale-funktionen.json`,
   `infofolie-umfrage-fehler.json`, `darstellungswechsel.json`).
   **Quiz mit einer KI erstellen:** `quizzes/KI-ANLEITUNG.md` (auch in der Bibliothek unter
   „Anleitung für KI herunterladen“) an die KI geben und Thema, Klasse und Anzahl der Fragen nennen –
   die Antwort-JSON importieren und im Editor nacharbeiten.
3. „Spiel starten“ → Einstellungen wählen (Punkte, Anonymität, Zeit …) → „Spiel erstellen“.
4. Beamer-Ansicht: QR-Code und PIN zeigen, mit „Start“ bzw. **Leertaste** weiter, **F** = Vollbild.

## Deployment (GitHub Pages)

1. Repository → Settings → Pages → Source: **GitHub Actions**.
2. Repository → Settings → Secrets and variables → Actions → **Variables**:
   `VITE_SUPABASE_URL` und `VITE_SUPABASE_ANON_KEY`.
3. Jeder Push auf `main` prüft (Lint, Format, Tests), baut und veröffentlicht die App unter
   `https://irrationalk.github.io/quizel/`. Pull Requests werden nur geprüft.
