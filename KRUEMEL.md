# KRUEMEL.md – Lernkrümel: Hausaufgaben mit Quizel-Aufgaben

> Zweites Werkzeug auf pausenbrot.net. Verbindliche Spezifikation, ergänzt `CLAUDE.md`
> (Design, Aufgabentypen, Arbeitsregeln und Datenschutz-Grundsätze gelten weiter).
> Status: **K1–K3 fertig (2026-12-21)**, live unter `lernkruemel.pausenbrot.net`. Erweiterungen nur nach Freigabe.

---

## 1. Ziel

Lehrkräfte geben Quizze aus der Quizel-Bibliothek als **Hausaufgabe** auf. SuS bearbeiten sie zu Hause
im eigenen Tempo am Handy, bekommen **sofort Rückmeldung** mit einem zweiten Versuch und am Ende
Prozent und Diagnose nach Themen. Die Lehrkraft sieht, **wer die Hausaufgabe gemacht hat und wie gut** –
je Hausaufgabe und über das ganze Schuljahr (Hausaufgabenkontrolle).

- Name: **Lernkrümel** – „kleine Häppchen für zu Hause“, passend zu Pausenbrot.
- Keine Schüler-Konten mit E-Mail/Passwort: Anmeldung über eine **persönliche Zugangskarte** (QR-Code).
- Kein Beamer, kein Countdown, keine Rangliste, keine Teams.

## 2. Aufbau (eine Codebasis, zwei Werkzeuge)

|                                                     | Quizel                                                             | Lernkrümel                                      |
| --------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------- |
| Repository, Supabase-Projekt, Aufgabentypen, Design | gemeinsam                                                          | gemeinsam                                       |
| Bibliothek, Editor, Kurslisten, Anmeldung Lehrkraft | **Lehrkräfte-Bereich in Quizel** (`quizel.pausenbrot.net/#/host…`) | nutzt denselben Bereich                         |
| SuS-Seite                                           | `quizel.pausenbrot.net` (PIN, live)                                | **`lernkruemel.pausenbrot.net`** (Hausaufgaben) |

- **Lehrkräfte arbeiten nur in Quizel.** Dort kommen hinzu: Button „Als Hausaufgabe aufgeben“ am Quiz,
  Menüpunkt „Hausaufgaben“, „Lernkrümel-Karten drucken“ an der Kursliste. Grund: Die Anmeldung gilt im
  Browser nur je Adresse; ein zweiter Lehrkräfte-Bereich hieße doppelte Anmeldung und doppelte Bibliothek.
  Die Lernkrümel-Kachel auf pausenbrot.net verlinkt „Für Lehrkräfte“ dorthin.
- **SuS-Seite Lernkrümel** ist ein eigener Einstieg im selben Repository: `kruemel.html` + `src/kruemel/`,
  eigener Build (`npm run build:kruemel`, wie `build:site`), eigener Upload-Ordner bei All-Inkl
  (`/lernkruemel.pausenbrot.net/`, eigener FTP-Zugang und GitHub-Secrets). HashRouter wie Quizel.
  `lernkrümel.pausenbrot.net` darf zusätzlich auf `lernkruemel.pausenbrot.net` weiterleiten.
- Wiederverwendet werden: Antwortbereiche (`PlayerView`) und Prüfung (`check`) aller Aufgabentypen,
  `publicPart`, `<MathText/>`, `<Graph/>`, Zahlentastatur, Entwürfe (`useDraft`), Zusammenfassung nach
  Themen (`core/summary`), Auswertung/Ampel (`core/results`), CSV (`core/csv`), UI-Komponenten, Tokens.
- Neue Logik liegt wie bei Quizel als **reine Funktionen** in `src/core/kruemel/` (Wertung, Versuche,
  Status „verspätet“, Jahresübersicht); Supabase nur als Transportschicht, dazu ein lokales Backend
  im Speicher für Tests.

## 3. Zugangskarten (Anmeldung der SuS)

**Ablauf**

1. Einmal zu Schuljahresbeginn: Lehrkraft öffnet ihre Kursliste → „Lernkrümel-Karten drucken“. Für jeden
   Namen ohne Karte wird ein Code erzeugt. Druckansicht A4: je Karte Name, Kursname, QR-Code, Code zum
   Abtippen, Adresse `lernkruemel.pausenbrot.net` und der Hinweis „QR-Code scannen oder Code eingeben. Gilt das ganze Schuljahr.“
2. Kind scannt die Karte → ist auf diesem Gerät angemeldet (anonyme Supabase-Sitzung im Browser,
   verknüpft mit dem Kind). Danach öffnet es einfach `lernkruemel.pausenbrot.net`.
3. Neues Gerät, Browserdaten gelöscht, privater Modus: Karte erneut scannen. **Mehrere Geräte** pro Kind erlaubt.
4. Karte verloren/weitergegeben: Lehrkraft klickt beim Kind „Neue Karte“ → neuer Code, **alle bisherigen
   Geräte des Kindes werden abgemeldet**. Einzelne Karte nachdrucken jederzeit möglich (gleicher Code).
5. Neues Kind im Kurs: in der Kursliste ergänzen, nur seine Karte drucken.
6. Gerät wechseln zu einem anderen Kind (Geschwister-Handy): neue Karte scannen ersetzt die Anmeldung
   auf diesem Gerät; ein Gerät gehört immer genau einem Kind.

**Technik**

- Code: 8 Zeichen aus einem Alphabet ohne Verwechslungsgefahr (ohne 0/O, 1/I/L), angezeigt als `K7M2-X9PQ`.
  Groß-/Kleinschreibung egal.
- QR-Inhalt: `https://lernkruemel.pausenbrot.net/#/karte/K7M2X9PQ` – der Code steht hinter `#` und gelangt
  so nicht in Server-Protokolle.
- Der Code ist für die Lehrkraft lesbar gespeichert (nur Besitzerin, RLS), damit Karten jederzeit
  nachgedruckt werden können. SuS lösen ihn nur über die RPC `kruemel_redeem_card` ein.
- Schutz vor Durchprobieren: höchstens 10 Fehlversuche je anonymer Sitzung und Stunde.
- Kinder werden aus der Kursliste übernommen (eigene Zeile je Kind mit stabiler ID). Wird ein Name in der
  Kursliste entfernt, bleibt das Kind mit seinen Ergebnissen erhalten, ist als „nicht mehr in der Liste“
  markiert und kann sich nicht mehr anmelden. Ein umbenannter Name gilt als neues Kind
  (Hinweis im Kurslisten-Editor, sobald Lernkrümel-Karten existieren).
- Kursliste löschen, zu der es Lernkrümel-Daten gibt: nur mit deutlicher Rückfrage („löscht alle Karten und
  Hausaufgaben-Ergebnisse dieses Kurses“).

## 4. Hausaufgabe aufgeben (Lehrkraft)

Bibliothek → Quiz → **„Als Hausaufgabe aufgeben“** (nur wenn das Quiz ohne Probleme geprüft ist, wie
„Spiel starten“). Dialog:

| Feld                              | Pflicht | Standard             |
| --------------------------------- | ------- | -------------------- |
| Kursliste                         | ja      | zuletzt verwendete   |
| Titel                             | ja      | Titel des Quiz       |
| **Freigabe** (Datum + Uhrzeit)    | ja      | jetzt                |
| **Abgabefrist** (Datum + Uhrzeit) | ja      | in 7 Tagen, 8:00 Uhr |
| Hinweis an die SuS (kurzer Text)  | nein    | –                    |
| Antworten pro Gerät mischen       | nein    | an                   |

- Frist muss nach der Freigabe liegen. Dieselbe Hausaufgabe kann mehreren Kursen aufgegeben werden
  (je Kurs eine eigene Hausaufgabe).
- Beim Aufgeben wird ein **Fragen-Schnappschuss** gespeichert (wie `game_questions`): Spätere Änderungen
  am Quiz verändern die Hausaufgabe nicht. Der öffentliche Teil (ohne Lösungen, via `publicPart`) wird
  getrennt gespeichert.
- Zeitlimits der Fragen werden ignoriert. Punkte-Einstellungen spielen keine Rolle.
- Vor der Freigabe änderbar: alles. Danach: Titel, Hinweis, Frist (verlängern/verkürzen); Freigabe nur,
  solange noch niemand angefangen hat. Löschen jederzeit mit Rückfrage.
- Keine Links nötig: Freigegebene Hausaufgaben erscheinen automatisch bei allen Kindern des Kurses.

## 5. Bearbeiten (SuS, `lernkruemel.pausenbrot.net`)

**Startseite „Meine Hausaufgaben“** (nach Anmeldung): Name des Kindes und Kurs, Liste aller freigegebenen
Hausaufgaben – „offen“ (mit Frist, z. B. „bis Do 8:00“), „angefangen (3/8)“, „erledigt · 75 %“,
„verspätet“. Noch nicht freigegebene erscheinen nicht. Ohne Anmeldung: Hinweis „Scanne deine
Lernkrümel-Karte“ und Feld für den Code.

**Ablauf je Frage**

1. Aufgabe mit Antwortbereich (gleiche Bedienung wie in Quizel), Fortschritt „Frage 3 von 8“.
2. „Prüfen“ → sofort Ergebnis:
   - vollständig richtig (100 %): ✓ „Richtig!“, Erklärung (falls vorhanden), „Weiter“.
   - sonst: Ergebnis (falsch bzw. „teilweise richtig – 2 von 3“), Rückmeldung zum gewählten typischen
     Fehler (falls vorhanden), **„Zweiter Versuch“** – die eigene Antwort ist vorausgefüllt und kann
     korrigiert werden.
3. Nach dem zweiten Versuch: Ergebnis, Rückmeldung, **richtige Lösung** und Erklärung, „Weiter“. Gezeigt
   werden nur Lösung und eigene Antwort, keine Stimmenzahlen oder Balken (`solo` in `RevealView`).
4. `poll`: einmal abgeben, keine Wertung. `slide`: nur lesen, „Weiter“.

- Fragen in fester Reihenfolge; man kann unterbrechen und später weitermachen (Stand je Frage und
  angefangene Eingaben werden gespeichert wie die Entwürfe in Quizel). Bereits beantwortete Fragen
  lassen sich ansehen, aber nicht neu beantworten.
- Nach der letzten Frage: **Ergebnisseite** mit Prozent, „x von y Fragen richtig“, Diagnose nach Themen
  (wie die Zusammenfassung in Quizel) und „In Versuch 2 verbessert“.
- Erledigte Hausaufgaben bleiben in der Liste und lassen sich ansehen (eigene Antworten, Lösungen,
  Erklärungen) – zum Wiederholen vor Klassenarbeiten.
- **Nach der Frist** kann weiter bearbeitet werden; die Abgabe wird als **„verspätet“** markiert
  (beim Kind und bei der Lehrkraft).

## 6. Wertung

- Je Frage zählt die `correctness` (0…1) aus dem Prüf-Modul des Aufgabentyps – teilweise richtig ist
  anteilig (2 von 3 Feldern = 2/3).
- Zweiter Versuch nur, wenn der erste nicht vollständig richtig war (correctness < 1).
- **Gewertet wird der bessere der beiden Versuche**, ohne Abzug für den zweiten Versuch.
- Ergebnis der Hausaufgabe = Durchschnitt über alle gewerteten Fragen (ohne `poll`/`slide`) in Prozent,
  auf ganze Prozent gerundet. Nicht bearbeitete Fragen zählen 0.
- Diagnose nach Themen (Tags) auf Basis der gewerteten Ergebnisse; zusätzlich gespeichert:
  Ergebnis des ersten Versuchs (für „in Versuch 2 verbessert“ und die Auswertung der Lehrkraft).

**Status je Kind und Hausaufgabe**

| Status     | Bedeutung                                           |
| ---------- | --------------------------------------------------- |
| fehlt      | noch nichts bearbeitet                              |
| angefangen | mindestens eine, aber nicht alle Fragen bearbeitet  |
| erledigt   | alle Fragen abgeschlossen bis zur Frist             |
| verspätet  | alle Fragen abgeschlossen, Abschluss nach der Frist |

Nach der Frist zeigt die Lehrkraft-Übersicht „angefangen“ als „unvollständig“.

## 7. Prüfung auf dem Server (Lösungen bleiben geheim)

Weil kein Lehrer-Rechner online ist, prüft eine **Supabase Edge Function** `kruemel-check`:

1. Eingabe: Hausaufgabe, Fragenindex, Antwort. Die Funktion bestimmt das Kind aus der angemeldeten
   anonymen Sitzung (Gerät → Kind) – nie aus Angaben des Clients.
2. Prüft: Hausaufgabe freigegeben, Kind gehört zum Kurs und ist aktiv, Frage noch nicht abgeschlossen,
   höchstens 2 Versuche, Antwort entspricht dem Schema des Aufgabentyps.
3. Lädt die Frage aus dem Schnappschuss, ruft die **gleiche `check`-Funktion** wie Quizel auf
   (`src/questions/*/check.ts`, beim Deploy gebündelt), speichert den Versuch und aktualisiert
   den Stand des Kindes – in einer Transaktion.
4. Antwort an das Handy: correctness, Rückmeldung zur gewählten Antwort; **Lösung und Erklärung nur**,
   wenn die Frage damit abgeschlossen ist (richtig oder zweiter Versuch).

- Die Funktion nutzt intern den `service_role`-Schlüssel aus den Supabase-Secrets – er kommt **nie**
  ins Repository oder Frontend.
- Lösungen liegen in einer Tabelle, die SuS nicht lesen dürfen; SuS sehen nur den öffentlichen Teil.
- Deploy der Funktion: per Supabase-CLI (`supabase functions deploy kruemel-check`), wahlweise
  automatisch im Deploy-Workflow mit einem GitHub-Secret `SUPABASE_ACCESS_TOKEN`.
  _Entschieden (2026-12-20):_ Supabase-CLI als Entwicklungswerkzeug und Edge Function (Deno-Laufzeit) sind erlaubt.
- Kosten: Free-Plan 500.000 Aufrufe im Monat; ein Kurs mit 25 Kindern und 10 Fragen braucht
  höchstens 500 Aufrufe je Hausaufgabe.

## 8. Lehrkräfte-Bereich (in Quizel)

| Route                                    | Ansicht                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `#/host/hausaufgaben`                    | Liste aller Hausaufgaben, gruppiert „geplant / läuft / abgelaufen“, Filter nach Kurs; je Zeile Kurs, Frist, „18 / 24 erledigt“ mit Balken, ⌀ Prozent, Menü „⋯“ (Bearbeiten, Löschen)                                                                                                                                                                                  |
| `#/host/hausaufgaben/:id`                | eine Hausaufgabe, aufgebaut wie die Auswertung in Quizel (`host/overview/`), Reiter **Personen** (Tabelle Kinder × Fragen mit Status und Prozent; Abschlusszeit als Tooltip und im CSV), **Themen** (Diagnose mit Ampel), **Fragen** (Anteil richtig im 1. Versuch und gesamt, häufigster Fehler, aufklappbar Verteilung/Lösung); CSV; Menü „⋯“ (Bearbeiten, Löschen) |
| `#/host/hausaufgaben/kurs/:courseListId` | **Jahresübersicht** des Kurses: Kinder × Hausaufgaben mit Status und Prozent, je Kind Anzahl erledigt/verspätet/fehlt und ⌀ Prozent; CSV                                                                                                                                                                                                                              |
| `#/host/teams` (Kursliste)               | zusätzlich „Lernkrümel-Karten drucken“ (alle bzw. einzelne), je Kind „Neue Karte“, Anzeige „angemeldet auf n Geräten“                                                                                                                                                                                                                                                 |

- Menüpunkt „Hausaufgaben“ in der Kopfzeile neben Bibliothek/Auswertungen.
- In der Bibliothek je Quiz zusätzlich „Als Hausaufgabe aufgeben“.
- CSV wie in Quizel (`;`, UTF-8 mit BOM, Dezimalkomma, Spalte „verspätet“).

## 9. Datenmodell (neue Migrationen, Namen vorläufig)

```sql
-- Kinder eines Kurses für Lernkrümel (aus course_lists übernommen)
kruemel_students (
  id uuid pk, owner_id uuid not null,
  course_list_id uuid references course_lists on delete cascade,
  name text not null,                  -- wie in der Kursliste
  card_code text not null,             -- 8 Zeichen, eindeutig, nur für die Besitzerin lesbar
  card_issued_at timestamptz,
  active boolean default true,         -- false = nicht mehr in der Kursliste
  unique (course_list_id, name)
)

-- angemeldete Geräte (anonyme Sitzung → Kind); ein Gerät gehört genau einem Kind
kruemel_devices (
  user_id uuid pk,                     -- anonyme Auth-ID
  student_id uuid references kruemel_students on delete cascade,
  created_at, last_seen
)

assignments (
  id uuid pk, owner_id uuid not null,
  quiz_id uuid references quizzes on delete set null,
  course_list_id uuid references course_lists on delete cascade,
  title text not null, note text,
  settings jsonb not null,             -- { shuffleOptions }
  public_questions jsonb not null,     -- ohne Lösungen (publicPart)
  question_count int not null,
  release_at timestamptz not null, due_at timestamptz not null,
  created_at, expires_at timestamptz   -- = due_at + 12 Monate (bei Friständerung mitgeführt)
)

assignment_questions (                 -- Schnappschuss MIT Lösungen, nur Besitzerin + Edge Function
  assignment_id uuid pk references assignments on delete cascade,
  questions jsonb not null
)

assignment_progress (                  -- Stand je Kind
  assignment_id, student_id, primary key (...),
  started_at, finished_at, late boolean, score numeric -- 0..1
)

assignment_attempts (                  -- jeder Versuch
  assignment_id, student_id, question_index int, attempt int check (attempt in (1,2)),
  payload jsonb not null, correctness numeric, feedback text, created_at,
  primary key (assignment_id, student_id, question_index, attempt)
)

assignment_drafts (                    -- angefangene Eingabe je Frage (Weitermachen)
  assignment_id, student_id, question_index, payload jsonb, updated_at, primary key (...)
)
```

**RLS**

| Tabelle                                  | Lehrkraft (Besitzerin)         | SuS (anonym, angemeldet als Kind)                     |
| ---------------------------------------- | ------------------------------ | ----------------------------------------------------- |
| kruemel_students                         | alles                          | nichts (eigener Name nur über RPC)                    |
| kruemel_devices                          | lesen (Anzahl Geräte), löschen | nichts (nur über RPC)                                 |
| assignments                              | alles                          | lesen, wenn eigener Kurs und freigegeben              |
| assignment_questions                     | alles                          | **nichts**                                            |
| assignment_progress, assignment_attempts | lesen, löschen                 | eigene Zeilen lesen; Schreiben nur über Edge Function |
| assignment_drafts                        | lesen                          | eigene Zeilen lesen; Schreiben nur über RPC           |

**RPCs / Funktionen**

| Funktion                                                     | Aufrufer  | Zweck                                                                                                         |
| ------------------------------------------------------------ | --------- | ------------------------------------------------------------------------------------------------------------- |
| `kruemel_redeem_card(code)`                                  | SuS       | Karte einlösen: Gerät mit dem Kind verknüpfen (ersetzt frühere Verknüpfung dieses Geräts), Versuchsbegrenzung |
| `kruemel_me()`                                               | SuS       | eigener Name, Kurs, Lehrkraft-Anzeige (nur Kursname)                                                          |
| `kruemel_my_assignments()`                                   | SuS       | freigegebene Hausaufgaben des eigenen Kurses mit eigenem Stand                                                |
| `kruemel_save_draft(assignment_id, question_index, payload)` | SuS       | angefangene Eingabe speichern                                                                                 |
| `kruemel-check` (Edge Function)                              | SuS       | Versuch prüfen und speichern (Abschnitt 7)                                                                    |
| `kruemel_sync_students(course_list_id)`                      | Lehrkraft | Kinder aus der Kursliste anlegen/als inaktiv markieren, fehlende Codes erzeugen                               |
| `kruemel_new_card(student_id)`                               | Lehrkraft | neuen Code erzeugen, alle Geräte des Kindes abmelden                                                          |
| `create_assignment(...)`                                     | Lehrkraft | Hausaufgabe mit Schnappschuss anlegen (prüft Kursliste gehört der Lehrkraft, Frist > Freigabe)                |

## 10. Datenschutz und Aufräumen

- Gespeichert werden: Name bzw. Kürzel aus der Kursliste (Empfehlung bleibt: Kürzel oder Vorname + Initiale),
  Antworten, Zeitpunkte, Ergebnisse. Keine E-Mail, kein Passwort, keine IP-Speicherung durch die App.
- **Hausaufgaben mit allen Ergebnissen werden 12 Monate nach der Abgabefrist automatisch gelöscht**
  (täglicher `pg_cron`-Job wie bei Spielen), früher jederzeit von Hand.
- Geräte-Verknüpfungen, die 13 Monate nicht genutzt wurden, werden gelöscht.
- Karten-Code nur im `#`-Teil der Adresse; Codes nur für die Lehrkraft lesbar.
- SuS sehen nur ihre eigenen Ergebnisse, nie die anderer Kinder.
- Datenschutzerklärung auf pausenbrot.net bekommt einen Abschnitt „Lernkrümel“ (Zweck: Hausaufgaben und
  Hausaufgabenkontrolle, Speicherdauer 12 Monate nach Frist, Rechtsgrundlage durch die Lehrkraft/Schule).
  Hinweis in der Kurzanleitung: ggf. mit dem schulischen Datenschutz abstimmen.

## 11. Gestaltung

- Gleiche Design-Tokens und Komponenten wie Quizel (Soft Brutalism, Pastell, kein Dunkelmodus).
- Eigenes **Lernkrümel-Logo** (Strichzeichnung im Pausenbrot-Stil, liefert die Lehrkraft bzw. wird gemeinsam
  abgestimmt); Logo oben links führt zu „Meine Hausaufgaben“.
- Ruhige Ansicht, eine Frage pro Bildschirm, große Touch-Flächen, Fortschrittsbalken; keine Zeitanzeige.
- Status immer mit Farbe **und** Text/Symbol (✓ erledigt, ⏰ verspätet, … angefangen, – fehlt).
- Kachel „Lernkrümel“ auf pausenbrot.net ersetzt „Weitere Werkzeuge – bald“, mit Kurzanleitung.

## 12. Tests

- **Unit:** Wertung (bester Versuch, anteilig, poll/slide ausgenommen, nicht bearbeitet = 0), Status
  inkl. verspätet/unvollständig, Jahresübersicht, Code-Erzeugung/-Format.
- **DB-Tests:** RLS (kein Zugriff auf Lösungen, fremde Kinder, fremde Kurse, nicht freigegebene
  Hausaufgaben), Karte einlösen inkl. Versuchsbegrenzung und „Neue Karte“ meldet Geräte ab,
  höchstens 2 Versuche, kein Versuch vor Freigabe, Aufräum-Job.
- **Edge Function:** Kernlogik als reine Funktion (`core/kruemel/grade.ts`) mit Unit-Tests; zusätzlich
  Live-Prüfung wie `test:rls` (Lösung erst nach Abschluss der Frage im Ergebnis).
- **E2E:** Lehrkraft gibt Hausaufgabe auf → 2 Kinder lösen per Karte ein, bearbeiten mit erstem/zweitem
  Versuch, eines verspätet → Übersicht und Jahresübersicht stimmen (lokales Backend wie `e2e.html`).

## 13. Etappen

**K1 – Grundlage**
Migrationen (Abschnitt 9) mit RLS und DB-Tests, Karten (Sync aus Kursliste, Code, Druckansicht,
„Neue Karte“), „Als Hausaufgabe aufgeben“, Edge Function `kruemel-check`, SuS-Seite Lernkrümel
(Karte einlösen, Meine Hausaufgaben, Bearbeiten mit zwei Versuchen, Ergebnisseite, Weitermachen),
Übersicht je Hausaufgabe.
_Fertig, wenn:_ Eine Hausaufgabe läuft mit 3 echten Geräten von der Karte bis zur Übersicht der Lehrkraft;
Lösungen sind vor Abschluss einer Frage nicht abrufbar (Live-Prüfung).

**K2 – Kontrolle über das Schuljahr**
Jahresübersicht je Kurs, Diagnose und Fragen-Statistik je Hausaufgabe, CSV, Hausaufgaben bearbeiten/
löschen, erledigte Hausaufgaben am Handy ansehen, Aufräum-Jobs.
_Fertig, wenn:_ Jahresübersicht und CSV stimmen mit den Einzelübersichten überein; Aufräumen getestet.

**K3 – Veröffentlichung**
Eigene Adresse `lernkruemel.pausenbrot.net` (Build, Upload, FTP-Zugang), Lernkrümel-Logo, Kachel und Kurzanleitung
auf pausenbrot.net, Datenschutz-Abschnitt.
_Fertig, wenn:_ Lernkrümel ist unter eigener Adresse erreichbar und auf pausenbrot.net verlinkt.

## 14. Status

| Etappe              | Status                  | Notizen                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spezifikation       | festgelegt (2026-12-20) | Name Lernkrümel; Lehrkräfte in Quizel, SuS auf lernkruemel.pausenbrot.net; Zugangskarten fürs Schuljahr; 2 Versuche, bester zählt, anteilig; Freigabe + Frist Pflicht, verspätet erlaubt und markiert; Löschen 12 Monate nach Frist; Edge Function + Supabase-CLI erlaubt.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| K1 Grundlage        | fertig (2026-12-20)     | Teil A (Datenbank): Migration `20261221000100_kruemel.sql` – Tabellen `kruemel_students` (Karte je Kind der Kursliste, Code nur für die Besitzerin lesbar), `kruemel_devices` (Gerät → Kind), `assignments` (+ `assignment_questions` mit Lösungen nur für Besitzerin und Edge Function), `assignment_progress`, `assignment_attempts`, `assignment_drafts`; RLS (Kinder lesen nur freigegebene Hausaufgaben ihres Kurses und eigene Zeilen); RPCs `kruemel_sync_students`, `kruemel_new_card`, `create_assignment`, `kruemel_redeem_card` (höchstens 10 Fehlversuche je Stunde), `kruemel_me`, `kruemel_my_assignments`, `kruemel_save_draft`, für die Edge Function (nur service_role) `kruemel_attempt_context` und `kruemel_record_attempt` (Datenbank entscheidet Abschluss, bester Versuch, Status, verspätet). Aufräumen im täglichen Job: Hausaufgaben 12 Monate nach der Frist, Geräte nach 13 Monaten ohne Nutzung; anonyme Konten mit Lernkrümel-Gerät bleiben. DB-Tests `supabase/tests/kruemel.test.sql`; reine Logik `src/core/kruemel/` (Karten-Codes, Wertung, Status) mit Unit-Tests. Teil B (Edge Function): `kruemel-check` – Logik in `src/kruemel/check/` (`handler.ts` laufzeitunabhängig, `server.ts` HTTP + Supabase nur per `fetch`, ohne supabase-js), Prüfung `core/kruemel/grade.ts` mit den gleichen Prüf-Modulen wie Quizel; mit Vite zu einer Datei gebündelt (`npm run build:edge`, `vite.edge.config.ts`), Deno-Einstieg `supabase/functions/kruemel-check/index.ts`. Kind nur aus der Sitzung, ungültige Antworten verbrauchen keinen Versuch, Lösung nur bei Abschluss. Deploy im Workflow mit Secret `SUPABASE_ACCESS_TOKEN` (`--no-verify-jwt --use-api`, kein Docker), von Hand `npm run deploy:edge`. `test:rls` prüft Lernkrümel-Tabellen, Prüf-RPCs und die Funktion. Teil C (Lehrkraft): Kursliste → „Lernkrümel-Karten (Hausaufgaben)“ (`host/kruemel/KruemelCards.tsx`: Kinder aus der gespeicherten Liste übernehmen, Code, „auf n Geräten angemeldet“, „Neue Karte“ mit Rückfrage, nicht mehr gelistete Kinder ausgegraut), Druckansicht `#/host/karten/:courseListId` (`?kind=` für eine Karte; 2 × 4 Karten je A4 mit Name, Kurs, Code, QR, Adresse); Hinweis im Kurslisten-Editor (geänderter Name = neues Kind) und deutliche Rückfrage beim Löschen. Bibliothek → „Als Hausaufgabe“ → `#/host/quiz/:id/hausaufgabe` (Kursliste – zuletzt verwendete –, Titel, Freigabe jetzt, Frist in 7 Tagen 8:00, Hinweis, Mischen; Schnappschuss mit öffentlichem Teil über `core/kruemel/assignment.ts`). Kopfzeile „Hausaufgaben“ → `#/host/hausaufgaben` (läuft / geplant / abgelaufen, Filter nach Kurs, „x / n erledigt“, ⌀ %) und `#/host/hausaufgaben/:id` (Status mit Symbol und Text, Ergebnis, Abschluss, Kinder × Fragen ✓/½/✗/…/–, Löschen). Bearbeiten, Diagnose, CSV folgen in K2. Teil D (Kinder): eigene Seite `kruemel.html` (vorläufig unter `quizel.pausenbrot.net/kruemel.html`, ab K3 eigene Adresse; die Karten-QR-Codes zeigen auf `…/kruemel.html#/karte/<Code>`, Adresse über `VITE_KRUEMEL_URL` änderbar), eigene Anmeldung im Browser (`kruemel-auth`, unabhängig von einer Lehrkraft-Sitzung). Karte scannen oder Code eintippen → „Meine Hausaufgaben“ (offen/angefangen/erledigt/verspätet mit Frist) → Bearbeiten Frage für Frage mit den Handy-Ansichten von Quizel, „Prüfen“ über die Edge Function, „Richtig!“/„Teilweise richtig“/„Leider falsch“ mit Rückmeldung, „Zweiter Versuch“ (eigene Antwort vorausgefüllt), Lösung und Erklärung erst nach Abschluss der Frage, Entwürfe ca. 0,8 s nach jeder Änderung gespeichert und nach Neuladen wieder da, „Später“ = an der Stelle weitermachen; Hinweis bei Bearbeitung nach der Frist. Ergebnisseite mit Prozent, „x von y Fragen richtig“, „In Versuch 2 verbessert“, nach Themen (`core/kruemel/summary.ts`) und „Antworten ansehen“. Schnittstelle `src/kruemel/backend.ts` mit Supabase-Umsetzung und `localServer.ts` (im Speicher, für Tests). Durchlauf-Test `tests/e2e/kruemel.e2e.ts` (Testseite `kruemel-e2e.html`, nur Entwicklungsserver): Lehrkraft-Übersicht und 2 Kinder, erster und zweiter Versuch, eines verspätet. Mit echten Geräten geprüft. Deploy lädt HTML erst nach den Programmdateien hoch (sonst während des Uploads weiße Seite). |
| K2 Kontrolle        | fertig (2026-12-21)     | Teil A (Bearbeiten): Migration `20261222000100_kruemel_edit.sql` – RPC `update_assignment` (ein Schritt: Titel, Hinweis, Zeiten, vor der Freigabe auch Kursliste, Mischen und Fragen samt Lösungs-Schnappschuss), Regeln im Trigger (vor der Freigabe alles; danach nur Titel/Hinweis/Frist, Freigabe nur solange niemand angefangen hat; Frist rechnet „verspätet“ neu); DB-Tests `kruemel_edit.test.sql`. Seite `#/host/hausaufgaben/:id/bearbeiten` (Button „Bearbeiten“ in der Übersicht, gesperrte Felder mit Begründung, „Fragen neu aus dem Quiz übernehmen“ vor der Freigabe), gemeinsames Formular `host/kruemel/AssignmentForm.tsx` mit „Als Hausaufgabe aufgeben“, Regeln in `core/kruemel/assignment.ts` (`assignmentEditRules`). Teil B (Auswertung je Hausaufgabe): unter der Tabelle Diagnose nach Themen mit Ampel (bester Versuch je Kind, nicht bearbeitet = 0) und je Frage Anteil richtig im 1. Versuch und gesamt, „zweiter Versuch, davon richtig“, häufigster Fehler (häufigste Rückmeldung nicht vollständig richtiger Versuche), aufklappbar Verteilung und Lösung (1. Versuch neben Endstand, wenn es 2. Versuche gibt) – `core/kruemel/stats.ts`, `host/overview/`. CSV „je Kind“ (Status, Ergebnis, Abschluss, verspätet, in Kursliste, je gewertete Frage bester Versuch in % und Anzahl Versuche) und „Übersicht“ (Fragen und Themen), `core/kruemel/csv.ts`. E2E prüft Statistik und CSV-Download. Teil C (Jahresübersicht): `#/host/hausaufgaben/kurs/:courseListId` (Link „Jahresübersicht …“ in der Hausaufgaben-Liste bei gewähltem bzw. einzigem Kurs, Kursname in der Übersicht einer Hausaufgabe) – Kinder × freigegebene Hausaufgaben (nach Frist) mit Status-Symbol und Prozent, je Kind erledigt/verspätet/fehlt und ⌀ (über Hausaufgaben mit abgelaufener Frist und bereits erledigte, fehlende zählen 0), Spaltenköpfe verlinken auf die Hausaufgabe; CSV mit Zählungen und je Hausaufgabe Status und Ergebnis. Grundlage ist `assignment_progress` (seitenweise geladen), `core/kruemel/year.ts` mit Test, dass Status und Ergebnis mit der Einzelübersicht übereinstimmen; E2E prüft die Jahresübersicht. Teil D (Abschluss): Handy „Meine Hausaufgaben“ in „Zu erledigen“ (dringendste zuerst) und „Erledigt“ (zum Wiederholen); Ergebnisseite mit „Alle Fragen“ (Symbol je Frage nach bestem Versuch, `questionMarks` in `kruemel/app/progress.ts`), angetippte Frage zeigt eigene Antwort, Lösung, Erklärung und bei zwei Versuchen das Ergebnis des 1. Versuchs; „Alle Fragen“ auch in der Fragenansicht. DB-Test `kruemel_cleanup.test.sql`: Löschen gut 12 Monate nach der Frist samt Lösungen, Stand, Versuchen und Entwürfen, 11 Monate bleibt, Fristverlängerung verschiebt das Löschen, Karten bleiben, Gerät 12 Monate bleibt / 13 Monate abgemeldet samt anonymem Konto, Nutzung frischt das Gerät auf, nur der Job darf aufräumen. E2E: Albert sieht die erledigte Hausaufgabe noch einmal an.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| K3 Veröffentlichung | fertig (2026-12-21)     | Teil A (eigene Adresse): eigener Build `npm run build:kruemel` (`vite.kruemel.config.ts`, `kruemel.html` als `index.html` in `dist-kruemel/`, eigener Ordner `public-kruemel/` mit `.htaccess`), Upload im Deploy mit Secrets `FTP_KRUEMEL_USER`/`FTP_KRUEMEL_PASSWORD` (gleiche Reihenfolge wie Quizel). Quizel liefert `kruemel.html` nicht mehr aus (noch keine Karten gedruckt); Karten-QR-Codes zeigen fest auf `https://lernkruemel.pausenbrot.net/` (`host/kruemel/kruemelUrl.ts`, im Entwicklungsserver auf das lokale `kruemel.html`, abweichend `VITE_KRUEMEL_URL`). Einrichtung im README („Lernkrümel unter eigener Adresse“). Name geändert zu **Lernkrümel** (Adresse `lernkruemel.pausenbrot.net`; interne Bezeichner, Tabellen und Edge Function behalten `kruemel`), Logo der Lehrkraft (Keks mit Biss, Wachsmalstil, Hintergrund freigestellt: `src/kruemel/app/lernkruemel-logo.webp`, Favicon und Touch-Icon in `public-kruemel/`) in der Kopfzeile, auf der Anmeldeseite und auf den gedruckten Karten. Teil B (pausenbrot.net): Kachel „Lernkrümel“ mit Logo statt „Weitere Werkzeuge – Bald“ („Zu Lernkrümel“, „Für Lehrkräfte“ → Quizel-Anmeldung), Kurzanleitung `site/lernkruemel-anleitung.html`, Abschnitt „5. Lernkrümel (Hausaufgaben)“ in der Datenschutzerklärung (Zweck, Daten, Löschfristen; Local Storage ergänzt), Impressum/Datenschutz-Links auf der SuS-Seite. Fertig, sobald die Subdomain live geprüft ist.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
