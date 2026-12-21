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

   **Deutsche Mail-Vorlagen:** unter Authentication → Emails → Templates den Inhalt aus
   `supabase/email-templates/` einfügen (Ansicht „Source“):

   | Vorlage in Supabase  | Betreff                                  | Datei                            |
   | -------------------- | ---------------------------------------- | -------------------------------- |
   | Confirm signup       | Bestätige deine Registrierung bei Quizel | `registrierung-bestaetigen.html` |
   | Reset password       | Neues Passwort für Quizel                | `passwort-zuruecksetzen.html`    |
   | Change email address | Quizel: E-Mail-Adresse ändern            | `email-aendern.html`             |

3. **Authentication → URL Configuration**
   - Site URL: `https://quizel.pausenbrot.net/`
   - Redirect URLs: `https://quizel.pausenbrot.net/` (während des Umzugs zusätzlich
     `https://irrationalk.github.io/quizel/`, für lokale Entwicklung `http://localhost:5173/`)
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

8. **Krümel – Edge Function `kruemel-check`** (prüft Hausaufgaben auf dem Server, Lösungen bleiben
   geheim): Die Logik steht in `src/kruemel/check/` und wird mit `npm run build:edge` nach
   `supabase/functions/kruemel-check/bundle/` gebündelt (nicht im Repository). Deployt wird
   automatisch im Workflow „CI & Deploy“, sobald das Secret `SUPABASE_ACCESS_TOKEN` gesetzt ist
   (Supabase → Account → Access Tokens). Von Hand: `SUPABASE_ACCESS_TOKEN=… npm run deploy:edge
-- --project-ref <ref>`. Die Schlüssel (`SUPABASE_URL`, `SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY`) setzt Supabase selbst für die Funktion; sie gehören nie ins
   Repository. Die JWT-Prüfung des Gateways ist aus (`--no-verify-jwt`), die Funktion prüft die
   Sitzung selbst über `/auth/v1/user`. Kontrolle: `npm run test:rls` meldet „Edge Function
   kruemel-check: ohne Karte abgelehnt“.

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

## Deployment

Quizel läuft unter **https://quizel.pausenbrot.net/**, die Startseite der Plattform (mit Impressum
und Datenschutzerklärung, Ordner `site/`) unter **https://pausenbrot.net/**. Beides liegt als
statische Dateien beim Webhoster All-Inkl. Jeder Push auf `main` prüft (Lint, Format, Tests,
Datenbank, E2E), baut und lädt hoch; Pull Requests werden nur geprüft.

| Befehl                  | Ergebnis                                                                  |
| ----------------------- | ------------------------------------------------------------------------- |
| `npm run build`         | Quizel → `dist/` (Basis `/`; mit `QUIZEL_BASE=/quizel/` für GitHub Pages) |
| `npm run build:site`    | Startseite → `dist-site/`                                                 |
| `npm run build:kruemel` | Krümel (SuS-Seite) → `dist-kruemel/`                                      |
| `npm run dev:site`      | Startseite lokal ansehen                                                  |

### All-Inkl (KAS) einrichten

1. **Domain/Subdomain:** Subdomain `quizel.pausenbrot.net` mit eigenem Ordner (z. B. `/quizel/`)
   anlegen; `pausenbrot.net` zeigt auf einen eigenen Ordner (z. B. `/pausenbrot/`).
   Für beide **SSL (Let’s Encrypt)** einschalten und „SSL erzwingen“ aktivieren.
2. **Zwei FTP-Zugänge** anlegen, jeweils **nur auf ihren Ordner** beschränkt
   (einer für Quizel, einer für die Startseite).
3. **Postfach** für den Mailversand (z. B. `quizel@pausenbrot.net`), DKIM für die Domain einschalten.
   In Supabase unter Authentication → Emails → SMTP Settings eintragen: Host = Server aus dem KAS
   (`w0….kasserver.com`), Port 465, Benutzer = Postfach-Name, Passwort = Postfach-Passwort.
4. **Vertrag zur Auftragsverarbeitung** mit All-Inkl im KAS abschließen.
5. **Impressum und Datenschutz** in `site/impressum.html` und `site/datenschutz.html` ausfüllen
   (alle Stellen „BITTE AUSFÜLLEN“). Solange Platzhalter darin stehen, wird die Startseite nicht
   hochgeladen (Warnung im Workflow).

### GitHub einrichten

Repository → Settings → Secrets and variables → Actions:

- **Variables:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (öffentliche Werte).
- **Secrets:** `FTP_HOST` (FTP-Server aus dem KAS), `FTP_QUIZEL_USER`, `FTP_QUIZEL_PASSWORD`,
  `FTP_SITE_USER`, `FTP_SITE_PASSWORD`. Ohne Secrets wird der Upload übersprungen.
  Hochgeladen wird per FTPS (verschlüsselt); veraltete Dateien werden danach gelöscht.
- **Secret** `SUPABASE_ACCESS_TOKEN` (optional): deployt die Edge Function `kruemel-check`.

### Krümel unter eigener Adresse

Die SuS-Seite von Krümel (Hausaufgaben) läuft unter **https://kruemel.pausenbrot.net/**
(Lehrkräfte arbeiten weiter in Quizel). Einmalig:

1. KAS: Subdomain `kruemel.pausenbrot.net` mit eigenem Ordner (z. B. `/kruemel/`), **SSL
   (Let’s Encrypt)** und „SSL erzwingen“. Optional `krümel.pausenbrot.net` (im KAS als
   `xn--krmel-lva.pausenbrot.net`) als Weiterleitung auf `https://kruemel.pausenbrot.net/`.
2. KAS: dritter FTP-Zugang, **nur auf den Krümel-Ordner** beschränkt.
3. GitHub: Secrets `FTP_KRUEMEL_USER` und `FTP_KRUEMEL_PASSWORD` (gleicher `FTP_HOST`).
   Ohne sie wird Krümel nicht hochgeladen.
4. Nach dem nächsten Deploy `https://kruemel.pausenbrot.net/` öffnen und eine Karte testen.
5. Dann Variable `KRUEMEL_URL` = `https://kruemel.pausenbrot.net/` setzen und den Workflow erneut
   laufen lassen: Neu gedruckte Karten zeigen auf die neue Adresse, und
   `quizel.pausenbrot.net/kruemel.html` leitet dorthin weiter (alte Karten funktionieren weiter).
   Geräte, die bisher unter der alten Adresse angemeldet waren, müssen ihre Karte einmal neu
   scannen (die Anmeldung gilt im Browser je Adresse).

### Übergang von GitHub Pages

Settings → Pages → Source: **GitHub Actions**. Solange die Variable `QUIZEL_URL` fehlt, läuft
Quizel zusätzlich wie bisher unter `https://irrationalk.github.io/quizel/`. Sobald die neue
Adresse funktioniert, `QUIZEL_URL` = `https://quizel.pausenbrot.net/` setzen: GitHub Pages leitet
dann nur noch weiter (auch Links aus alten QR-Codes wie `#/join/123456`).
