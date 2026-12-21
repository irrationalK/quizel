# CLAUDE.md – Quizel: Live-Quiz für den Matheunterricht

> Arbeitstitel: **Quizel** (Seitentitel, Logo-Schriftzug und Paketname `quizel`). Ein endgültiger Name kann später folgen.
> Diese Datei ist die verbindliche Spezifikation. Lies sie zu Beginn jeder Sitzung.
> Halte den Abschnitt **„Projektstatus“** am Ende immer aktuell.
> Zweites Werkzeug **Lernkrümel** (Hausaufgaben, gleiche Codebasis): Spezifikation in `KRUEMEL.md` – lies sie, wenn es um Lernkrümel/Hausaufgaben geht.

---

## 1. Ziel des Projekts

Ein eigenes Live-Quiz-System für den Unterricht, im Ablauf vergleichbar mit bekannten Quiz-Apps:
Die Lehrkraft startet ein Quiz am Beamer, die Schülerinnen und Schüler (SuS) treten per QR-Code
mit dem Smartphone bei und beantworten die Fragen live.

Besonderheiten gegenüber bestehenden Tools:

- **Mathe-taugliche Aufgabentypen** (Formeln, Funktionsgraphen, Punkte anpinnen, Zahleneingabe mit Brüchen, Zuordnen von Term ↔ Graph …).
- **Einzel- und Teammodus**, Teams wahlweise frei wählbar, zufällig, nach vorbereiteter Liste oder von Hand zugeteilt.
- **Diagnose statt nur Punkte**: Falsche Antwortoptionen können typische Fehler abbilden und eine Rückmeldung tragen; Auswertung nach Themen (Tags).
- **Datensparsam** (keine Schüler-Accounts, nur Spitznamen/Kürzel, EU-Server, automatische Löschung).
- **Wiederverwendbar** für den gesamten Unterricht, nicht nur für eine Stunde.

**Wichtig:** Name, Logo, Farbschema, Sounds und Gestaltung bekannter Quiz-Produkte werden **nicht** kopiert. Das Tool bekommt eine eigene Gestaltung.

---

## 2. Technik-Stack (festgelegt)

| Bereich | Technik |
|---|---|
| Frontend | Vite + React + TypeScript |
| Routing | React Router mit **HashRouter** (wegen GitHub Pages) |
| Styling | **CSS Modules** + globale Design-Tokens als CSS-Variablen (`src/styles/tokens.css`), siehe Abschnitt 5.3 |
| Schriften | Lokal eingebunden über `@fontsource` (**kein** Laden von Google-Servern – Datenschutz) |
| Backend | **Supabase** (Region **Frankfurt / eu-central-1**): Postgres, Realtime, Auth, Storage |
| Hosting | Webhoster All-Inkl (Deutschland): Quizel unter `quizel.pausenbrot.net`, Plattform-Startseite unter `pausenbrot.net`; Upload per GitHub Actions (FTPS). GitHub Pages nur noch Übergang/Weiterleitung |
| Validierung | `zod` (Quiz-Format, Editor, Import) |
| Formeln | `katex` (Inline `$…$`, Block `$$…$$`) |
| Graphen | `jsxgraph` (Funktionsgraphen, Punkte, Schieberegler, Anpinnen) |
| Term-Auswertung | `mathjs` (Terme sicher auswerten, **niemals `eval`**) |
| Drag & Drop | `@dnd-kit` (touchfähig) |
| QR-Code | `qrcode` (wird im Browser erzeugt, kein externer Dienst) |
| Tests | `vitest` (Unit), `playwright` (E2E), eigenes Simulationsskript (Last) |

Neue Abhängigkeiten nur nach Rückfrage.

---

## 3. Architektur

### 3.1 Grundprinzip: Host-autoritativ

- Der **Host** ist der Lehrer-Rechner, der am Beamer hängt (Lehrer- und Beamer-Ansicht sind derselbe Browser-Tab).
- Nur der Host kennt die **Lösungen** (Quizze sind nur für die Besitzerin/den Besitzer lesbar).
- Der Host schreibt den **öffentlichen Teil** der aktuellen Frage (ohne Lösung) in die Spiel-Zeile `games.public_question`.
- SuS-Geräte lesen nur `games` (Spielzustand) und ihre eigenen Zeilen.
- SuS senden Antworten **nur über die RPC-Funktion `submit_answer`** (prüft Zeitfenster, Runde, Spieler).
- Beim Auflösen holt der Host alle Antworten, **prüft sie mit den Prüf-Modulen** (siehe Aufgabentypen), berechnet Punkte und schreibt die Ergebnisse über die RPC `apply_results` zurück.
- So kann niemand über die Browser-Konsole Lösungen lesen oder Punkte manipulieren.

### 3.2 Echtzeit

- SuS und Host abonnieren per Supabase Realtime (`postgres_changes`) die Zeile ihres Spiels in `games`.
- Der Host abonniert zusätzlich neue Zeilen in `answers` und `players` seines Spiels (Live-Zähler „x von y haben geantwortet“, Lobby).
- Bei (Wieder-)Verbindung liest jeder Client den **aktuellen Zustand per Abfrage** neu ein – der Zustand liegt immer in der Datenbank, nie nur im Client.

### 3.2a Spiellogik unabhängig von Supabase

- Ablauf, Punkteberechnung und Prüfung liegen als **reine Funktionen** in `src/core/` (`gameState.ts` als Reducer, `scoring.ts`, Prüf-Module der Aufgabentypen).
- Supabase ist nur die Transportschicht (`src/lib/gameBackend.ts`). Eine zweite Implementierung `localBackend.ts` hält alles im Speicher.
- Dadurch funktioniert der **Testmodus** (Abschnitt 7.5) ohne Datenbank, und die Logik ist gut testbar.

### 3.3 Zeit

- Alle Zeitpunkte kommen von der Datenbank (`now()`), nie von den Geräten.
- `games.phase_started_at` und `games.phase_ends_at` setzt die RPC `start_phase`.
- Clients bestimmen ihre Uhrabweichung einmalig über die RPC `server_now()` und zeigen den Countdown damit korrigiert an.
- `submit_answer` akzeptiert Antworten bis `phase_ends_at + 1 Sekunde` (Toleranz für Netzlatenz) und speichert `response_ms` (serverseitig berechnet).

### 3.4 Anmeldung

- **Lehrkraft:** Supabase Auth mit **E-Mail + Passwort** (inkl. „Passwort vergessen“ per E-Mail). Konten manuell anlegen oder **Registrieren mit Einladungscode** (`#/login/registrieren`): Codes in `private.invite_codes` (per SQL, optional `max_uses`/`expires_at`); ein gültiger Code schaltet das neue Konto per Trigger auf `auth.users` frei, Vorab-Prüfung über RPC `check_invite_code`. Da Supabase anonyme Anmeldungen als Registrierung zählt, bleiben Registrierungen technisch erlaubt („Confirm email“ an); Lehrkraft ist nur, wer in der **Freigabeliste `private.teachers`** steht (per SQL gepflegt, siehe README).
- **SuS:** Supabase **Anonymous Sign-In**. Die Sitzung liegt im Browser-Speicher, dadurch funktioniert der Wiedereinstieg nach Neuladen / gesperrtem Bildschirm automatisch.

---

## 4. Datenmodell (Supabase / Postgres)

Alle Änderungen am Schema **nur über neue Migrationsdateien** in `supabase/migrations/`. Bestehende Migrationen nie verändern.

```sql
-- Quizze (gehören der Lehrkraft)
quizzes (
  id uuid pk default gen_random_uuid(),
  owner_id uuid not null references auth.users,
  title text not null,
  description text,
  tags text[] default '{}',           -- z. B. {'EF','ganzrationale Funktionen'}
  settings jsonb not null default '{}', -- Standard-Spieleinstellungen (siehe 6.3)
  questions jsonb not null default '[]',-- Array von Fragen (Format siehe Abschnitt 7)
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  folder_id uuid references quiz_folders on delete set null -- Ordner in der Bibliothek
)

-- Ordner der Bibliothek (Unterordner über parent_id, höchstens 5 Ebenen, Name je Ordner eindeutig).
-- Löschen: Quizze und Unterordner wandern eine Ebene nach oben.
quiz_folders (
  id uuid pk, owner_id uuid not null,
  parent_id uuid references quiz_folders on delete set null,
  name text not null
)

-- Kurslisten: Namen bzw. Kürzel eines Kurses für Einzelspiele ("Namen aus Kursliste")
course_lists (
  id uuid pk, owner_id uuid not null,
  name text not null,                  -- z. B. 'EF Mathe'
  members text[] not null              -- höchstens 120, je höchstens 20 Zeichen; Empfehlung: Kürzel oder „Vorname + Initiale“
)

-- Vorbereitete Team-Listen (z. B. pro Kurs wiederverwendbar)
team_presets (
  id uuid pk, owner_id uuid not null,
  name text not null,                  -- z. B. 'EF Mathe – Häuser'
  teams jsonb not null                 -- [{ "name": "...", "color": "#...", "icon": "...", "members": ["AB","CD"] }]
)                                      -- members = Kürzel, KEINE Klarnamen

-- Spiele (eine Durchführung eines Quiz)
games (
  id uuid pk, owner_id uuid not null,
  quiz_id uuid references quizzes on delete set null,
  quiz_title text not null,            -- Kopie, falls das Quiz später gelöscht wird
  pin text not null,                   -- 6 Ziffern, eindeutig unter aktiven Spielen
  mode text not null check (mode in ('single','team')),
  settings jsonb not null,             -- Einstellungen dieses Spiels (siehe 6.3)
  status text not null check (status in ('lobby','question','closed','reveal','leaderboard','finished')),
  current_index int default -1,
  round int default 1,                 -- 2 = Neuabstimmung (Peer Instruction)
  question_count int not null,
  public_question jsonb,               -- aktuelle Frage OHNE Lösung
  reveal jsonb,                        -- Lösung + Statistik, erst ab Status 'reveal'
  distribution jsonb,                  -- Antwortverteilung ohne Lösung (für 'closed')
  leaderboard jsonb,                   -- Top-Liste Spieler bzw. Teams
  phase_started_at timestamptz,
  phase_ends_at timestamptz,
  created_at timestamptz default now(),
  expires_at timestamptz default now() + interval '14 days'
)

teams (
  id uuid pk, game_id uuid references games on delete cascade,
  name text, color text, icon text, sort int,
  score numeric default 0
)

roster (                               -- nur bei Team-Zuteilung 'roster'
  game_id uuid references games on delete cascade,
  code text,                           -- Kürzel
  team_id uuid references teams on delete cascade,
  primary key (game_id, code)
)

players (
  id uuid pk, game_id uuid references games on delete cascade,
  user_id uuid not null,               -- anonyme Auth-ID
  nickname text not null,
  team_id uuid references teams,
  score numeric default 0,
  kicked boolean default false,
  joined_at timestamptz default now(),
  last_seen timestamptz default now(),
  unique (game_id, user_id),
  unique (game_id, nickname)
)

answers (
  id uuid pk, game_id uuid references games on delete cascade,
  player_id uuid references players on delete cascade,
  question_index int not null,
  round int not null default 1,
  payload jsonb not null,              -- Antwort, Format je Aufgabentyp
  confidence int,                      -- 1–3, falls Sicherheitsabfrage aktiv
  response_ms int,                     -- serverseitig berechnet
  created_at timestamptz default now(),
  -- vom Host beim Auflösen gesetzt:
  correctness numeric,                 -- 0..1 (Teilpunkte möglich)
  points numeric,
  feedback text,                       -- z. B. Rückmeldung zur gewählten falschen Option
  auto_submitted boolean default false,-- nicht abgeschickt, letzter Stand übernommen
  unique (game_id, player_id, question_index, round)
)

-- Teamrunde (6.6): Verteilung der Antworten aus Runde 1 je Team, vom Host vor Runde 2 geschrieben
team_round_hints (
  game_id uuid references games on delete cascade,
  question_index int not null,
  team_id uuid references teams on delete cascade,
  hint jsonb not null,                 -- { members, answered, distinct, counts?, values?, pins? } – ohne Namen, ohne Lösung
  created_at timestamptz default now(),
  primary key (game_id, question_index, team_id)
)

-- Letzter Stand: angefangene, nicht abgeschickte Antworten (nur über RPC save_draft)
answer_drafts (
  game_id, player_id, question_index, round,   -- wie answers
  payload jsonb not null,
  updated_at timestamptz default now(),
  primary key (game_id, player_id, question_index, round)
)
```

### 4.1 Row Level Security (RLS) – auf allen Tabellen aktiv

| Tabelle | Lehrkraft (Besitzer) | SuS (anonym) |
|---|---|---|
| quizzes, quiz_folders, team_presets, course_lists | alles | nichts |
| games | alles (eigene) | lesen, wenn eigener Spieler im Spiel und nicht gekickt |
| teams | alles | lesen im eigenen Spiel |
| roster | alles | nichts (Kürzel-Liste nur über `lookup_game`) |
| players | alles im eigenen Spiel | eigene Zeile lesen |
| answers | alles im eigenen Spiel | eigene Zeilen lesen; Schreiben **nur über RPC** |
| team_round_hints | alles im eigenen Spiel | lesen **nur für das eigene Team** (aktiver Spieler dieses Teams) |
| answer_drafts | alles im eigenen Spiel | eigene Zeilen lesen; Schreiben **nur über RPC** |

### 4.2 RPC-Funktionen (`security definer`, Eingaben streng prüfen)

| Funktion | Aufrufer | Zweck |
|---|---|---|
| `server_now()` | alle | Serverzeit für Countdown-Korrektur |
| `check_invite_code(code)` | alle | Einladungscode vor dem Registrieren prüfen (nur gültig/ungültig) |
| `lookup_game(pin)` | alle | Lobby-Infos: Modus, Team-Zuteilungsart, Teamnamen, ggf. Kürzel-Liste, Spitznamen-Modus. Nur bei Status ≠ 'finished'. |
| `join_game(pin, nickname, code?, team_id?)` | SuS | Spieler anlegen bzw. bestehenden Spieler (gleiche `user_id`) zurückgeben; Team je nach Zuteilungsart setzen; Namen prüfen (Länge, Sperrliste, Eindeutigkeit). |
| `submit_answer(game_id, question_index, round, payload, confidence?)` | SuS | Nur wenn Status 'question', Index/Runde aktuell, Zeit nicht abgelaufen, Spieler nicht gekickt. Einmal pro Runde. Runde 2 nicht für Spieler, die erst während Runde 2 beigetreten sind (`joined_late`). |
| `set_confidence(game_id, question_index, round, confidence)` | SuS | Sicherheitsabfrage (1–3) zur eigenen, schon abgegebenen Antwort nachtragen; nur solange die Frage läuft bzw. geschlossen ist. |
| `save_draft(game_id, question_index, round, payload)` | SuS | Letzten Stand einer angefangenen Antwort speichern (gleiche Prüfungen wie `submit_answer`; nichts, wenn schon abgegeben). |
| `promote_drafts(game_id, question_index, round, response_ms?)` | Host | Beim Schließen einer Runde: Entwürfe nicht abgegebener Spieler als Antworten übernehmen (`auto_submitted`), Entwürfe löschen. |
| `start_phase(game_id, status, index, round, duration_s?)` | Host | Status wechseln, Zeitstempel serverseitig setzen |
| `apply_results(game_id, results jsonb)` | Host | Ergebnisse (correctness, points, feedback) in `answers` schreiben, Punkte von Spielern/Teams aktualisieren – in einer Transaktion |
| `create_game(quiz_id, mode, settings, team_setup)` | Host | Spiel mit eindeutiger PIN, Teams und ggf. Roster anlegen |
| `assign_roster_name(game_id, player_id, code)` | Host | Einzelspiel mit Kursliste: Spieler bekommt einen anderen Namen der Liste; ist er vergeben, tauschen die beiden Spieler ihre Namen |

### 4.3 Aufräumen

- Spiele haben `expires_at` (Standard 14 Tage). Ein `pg_cron`-Job löscht abgelaufene Spiele täglich (alle abhängigen Daten per `on delete cascade`).
- Die Lehrkraft kann ein Spiel jederzeit manuell löschen (nach optionalem CSV-Export).

---

## 5. Ansichten und Routen

| Route | Ansicht |
|---|---|
| `#/` | Startseite für SuS: PIN eingeben |
| `#/join/:pin` | Ziel des QR-Codes: Beitritt (Spitzname bzw. Kürzel/Team wählen) |
| `#/play/:gameId` | SuS-Spielansicht |
| `#/login` | Login Lehrkraft |
| `#/login/registrieren` | Registrieren als Lehrkraft (E-Mail, Passwort, Einladungscode) |
| `#/host` | Quiz-Bibliothek mit Ordnern (`?ordner=<id>`; Liste, Suche, Import, Neues Quiz) |
| `#/host/quiz/:id` | Quiz-Editor mit Live-Vorschau |
| `#/host/quiz/:id/start` | Spiel einrichten: Modus, Einstellungen, Teams |
| `#/host/game/:id` | Host-/Beamer-Ansicht während des Spiels |
| `#/host/game/:id/results` | Auswertung nach dem Spiel |
| `#/host/teams` | Kurs- und Team-Listen verwalten (`?art=team` für Team-Listen) |
| `#/host/games` | Auswertungen: gespielte Spiele (Auswertung, Export, Löschen) |
| `#/host/konto` | Mein Konto: E-Mail-Adresse und Passwort ändern |

### 5.1 Beamer-/Host-Ansicht (16:9, aus 8 m Entfernung lesbar)

- **Lobby:** großer QR-Code, PIN, Beitritts-URL, Liste/Kacheln der beigetretenen SuS (nach Team gruppiert), Drag & Drop zum Umsortieren, Spieler entfernen/umbenennen, Button „Start“.
- **Frage:** Aufgabentext (KaTeX), ggf. Graph/Bild, Countdown, Zähler „x / y geantwortet“, Buttons „Zeit beenden“, „Überspringen“.
- **Geschlossen (`closed`):** Antwortverteilung **ohne** Markierung der Lösung. Buttons „Auflösen“ und (falls erlaubt) „Neu abstimmen“.
- **Auflösung:** richtige Antwort, Verteilung (bei Neuabstimmung: Runde 1 vs. Runde 2), Erklärung.
- **Rangliste:** Top 5 Spieler bzw. alle Teams. Kann pro Spiel ausgeschaltet werden.
- **Ende:** Podium (Top 3 bzw. Teams).
- Tastaturkürzel: `Leertaste` = weiter, `R` = neu abstimmen, `F` = Vollbild.

### 5.2 SuS-Ansicht (Smartphone, Hochformat, mobile first)

- Beitreten → Warten in der Lobby („Du bist in Team …“).
- Frage: Aufgabentext wird **auch auf dem Handy** angezeigt (Einstellung: „nur am Beamer“ möglich), Antwortbereich, große Touch-Flächen (mind. 48 px), möglichst kein Scrollen.
- Nach Abgabe: „Antwort gespeichert – warte auf die anderen“.
- **Letzter Stand wird gewertet:** Wer nicht abschickt, aber schon etwas eingestellt hat (z. B. Reihenfolge verschoben, Zahl eingegeben), dessen letzter Stand wird beim Schließen der Runde als Antwort übernommen (Zeit = volles Zeitlimit; in Runde 2 der Teamrunde zählt auch die vorausgewählte Antwort aus Runde 1). Das Handy speichert ca. 0,8 s nach jeder Änderung und kurz vor Zeitende; nach Neuladen ist der Stand wieder da. Hinweis „Nicht abgeschickt – dein letzter Stand wird/wurde gewertet.“ Überspringen übernimmt nichts; der Zähler „x / y geantwortet“ zählt nur Abgaben.
- Auflösung: richtig/teilweise/falsch, Punkte, ggf. Rückmeldung zur gewählten Option.
- Rangliste: eigene Platzierung bzw. Team-Platzierung.
- Ende: persönliche Zusammenfassung, **nach Tags gruppiert** (z. B. „Symmetrie: 2/3 richtig“).
- Bei Verbindungsabbruch: dezenter Hinweis „Verbindung wird wiederhergestellt …“, danach automatisch weiter.

### 5.3 Designsystem: „Soft Brutalism“

**Leitidee:** Klare, sichtbare Umrandungen, markante Boxen, harte Versatzschatten, reduzierte Palette aus **matten Pastelltönen**. Modern und leicht technisch, aber freundlich („soft“ durch abgerundete Ecken, weiches Schwarz und Pastell statt Neon). Hintergrund mit dezentem **Punkteraster** – erinnert an Kästchenpapier.

**Design-Tokens** (`src/styles/tokens.css`, alle Komponenten nutzen ausschließlich diese Variablen):

```css
:root {
  /* Grundfarben – pastell, matt */
  --yellow: #F5D77A;  --yellow-soft: #FBEDBF;
  --red:    #EE9A8F;  --red-soft:    #F9D3CD;
  --blue:   #93C3E6;  --blue-soft:   #D3E7F5;
  --green:  #A3D69C;  --green-soft:  #D6EFD2;

  /* Neutrale */
  --ink:   #1F1F1F;   /* Linien und Text – weiches Schwarz */
  --paper: #FFFBF3;   /* Seitenhintergrund – warmes Off-White */
  --sand:  #F1ECE1;   /* ruhige Flächen, deaktiviert */
  --muted: #6B665E;   /* Sekundärtext */

  /* Bedeutung */
  --correct: var(--green);
  --wrong:   var(--red);
  --focus:   var(--blue);

  /* Linien, Ecken, Schatten */
  --line: 2.5px solid var(--ink);
  --line-strong: 3px solid var(--ink);       /* Beamer */
  --radius: 12px;  --radius-sm: 8px;  --radius-pill: 999px;
  --shadow: 4px 4px 0 var(--ink);            /* harter Versatz, keine Unschärfe */
  --shadow-lg: 6px 6px 0 var(--ink);
  --shadow-pressed: 1px 1px 0 var(--ink);

  /* Abstände (4er-Raster) */
  --s1: 4px; --s2: 8px; --s3: 12px; --s4: 16px; --s5: 24px; --s6: 32px; --s7: 48px;

  /* Schrift */
  --font-sans: 'Lexend', system-ui, sans-serif;      /* auf Lesbarkeit optimiert */
  --font-mono: 'JetBrains Mono', ui-monospace, monospace; /* PIN, Codes */
}
```

**Kontrast:** `--ink` auf allen Pastelltönen erfüllt WCAG AA deutlich. Text immer in `--ink`, nie weiß auf Pastell.

**Komponenten-Regeln:**

| Element | Gestaltung |
|---|---|
| Karte/Box | Füllung Pastell oder `--paper`, `--line`, `--radius`, `--shadow` |
| Button | wie Karte; Hover: `translate(-1px,-1px)` + `--shadow-lg`; Gedrückt: `translate(3px,3px)` + `--shadow-pressed` („Eindrück-Effekt“) |
| Eingabefeld | `--paper`, `--line`, `--radius-sm`; aktiv/Fokus: Versatzschatten in `--yellow-soft` (Token `--shadow-field`), überall gleich (Text, Zahl, Auswahl, Textbereich) |
| Sticker/Badge | kleine Box, leicht gedreht (−3° bis 3°), z. B. für „Neu abstimmen“, Team-Namen, Punkte |
| Hervorhebung | Markierung hinter Wörtern (Pastellstreifen unter der unteren Texthälfte), sparsam |
| Überschriften | Lexend 700–800, groß, eng gesetzt |
| Hintergrund | `--paper` mit Punkteraster (`radial-gradient`, 1 px Punkte in `--ink` mit ca. 12 % Deckkraft, Abstand 20 px) |
| Richtig/Falsch | Farbe **plus** Symbol ✓ / ✗ und Text, nie nur Farbe |

**Antwortoptionen:** Kachel in `--paper`, unterschieden durch den **Buchstaben** A–F in einem kleinen gelben Kästchen (`--yellow`) – bei allen Aufgabentypen gleich; keine Formen, keine weiteren Farben. Die eigene Wahl wird pastellblau (`--blue-soft`) mit ✓-Abzeichen an der Ecke. **Buttons** für Aktionen (Weiter, Beitreten, Abgeben, Spiel erstellen, Anmelden …) sind gelb (`--yellow`, Hauptfarbe der Seite, Standard der Button-Komponente), auf der Zahlentastatur sind die Ziffern weiß (`--paper`), Rechenzeichen und Löschen pastellgelb (`--yellow-soft`), das aktive Eingabefeld hat einen pastellgelben Versatzschatten; Nebenaktionen in `--paper`, Löschen/Entfernen in `--red-soft`. **Blau** dient gezielt als Akzent (Tastatur-Fokus bei Buttons und Auswahlfeldern, „deine Wahl“, Hinweis-Sticker); ist „deine Wahl“ bei der Auflösung falsch, wird sie pastellrot (`--red-soft`) mit ✗, ist sie richtig, pastellgrün (`--green-soft`) mit ✓. Grün und Rot bleiben der Rückmeldung richtig/falsch vorbehalten.

**Logo:** Auf jeder Seite oben links; führt zur Startseite (Lehrkraft: zur Bibliothek).

**Beamer:** gleiche Tokens, aber `--line-strong`, Schriftgrößen per `clamp()` an die Bildschirmbreite gekoppelt, aus 8 m lesbar.

**Bewegung:** kurz und federnd (≤ 250 ms), z. B. Karten „ploppen“ auf; `prefers-reduced-motion` respektieren. Ausnahme Beamer: Zwischenstand (erst alter Stand, dann „+N“ und Hochzählen, dann rutschen die Zeilen auf die neuen Plätze) und Podium (Platz 3, 2, 1 nacheinander, dann die übrigen) dürfen länger dauern. Die gelbe Markierung der Navigation gleitet weich (ca. 380 ms, ohne Nachfedern).

**Illustrationen:** eigene Strichzeichnungen im selben Stil (Linie in `--ink`, Pastellfüllung). Keine Grafiken aus fremden Designs übernehmen.

**Weiteres:**
- Sounds/Musik nur am Beamer, abschaltbar (Standard: aus).
- Alle Texte der Oberfläche auf **Deutsch**, SuS werden geduzt.
- Eine **Style-Guide-Seite** `#/styleguide` (nur für die Lehrkraft) zeigt alle Komponenten und Farben – dient als Referenz und zum Testen.

### 5.4 Tier-Piktogramme (Teams und Avatare)

- Eigene SVG-Piktogramme im Ordner `src/ui/animals/`, einheitlicher Stil: **süß und einfach**, frontaler Kopf, Kontur 2,5 px in `--ink` mit runden Enden, Pastellfüllung, Punktaugen, kleine Wangen-Bäckchen. `viewBox="0 0 64 64"`, als React-Komponenten mit Farbe als Prop.
- Selbst gezeichnet (keine fremden Icon-Sets, keine bekannten Figuren).

| Nr. | Standard-Team | Tier | Farbe |
|---|---|---|---|
| 1 | Füchse | Fuchs | `--red` |
| 2 | Wale | Wal | `--blue` |
| 3 | Küken | Küken | `--yellow` |
| 4 | Frösche | Frosch | `--green` |
| 5 | Igel | Igel | `--red-soft` |
| 6 | Eulen | Eule | `--blue-soft` |
| 7 | Pandas | Panda | `--yellow-soft` |
| 8 | Katzen | Katze | `--green-soft` |

Weitere Tiere (für Avatare, Zufallsnamen und zur freien Wahl als Team-Tier): Hase (`--blue-soft`), Bär (`--red`), Maus (`--green-soft`), Pinguin (`--blue`), Koala (`--green`), Löwe (`--yellow`), Schaf (`--yellow-soft`), Otter (`--red-soft`) – insgesamt **16 Tiere**. Liste in `src/core/animals.ts`, gleiche Liste in der Datenbank (`private.generate_nickname`).

- Höchstens 8 Teams. Namen, Farbe und Tier sind pro Spiel änderbar.
- **Zufallsnamen** für SuS: freundliches Adjektiv + eines der 16 Tiere, z. B. „Schlauer Igel“, „Flinke Eule“. Der Avatar ist das passende Tier.

---

## 6. Spielablauf

### 6.1 Zustände

```
lobby → question → closed → reveal → leaderboard → question (nächste) … → finished
                     │
                     └─(Neu abstimmen)→ question (round 2) → closed → reveal …

mit Teamrunde (6.6), je Frage mit richtiger Antwort:
question (round 1, allein) →(automatisch, ca. 3 s „Jetzt im Team!“)→ question (round 2, Team) → closed → reveal …
```

- `question → closed`: Zeit abgelaufen, alle haben geantwortet oder Host beendet.
- Mit Teamrunde endet Runde 1 genauso, führt aber ohne Klick zu `question` (Runde 2); erst danach folgt `closed`. Bei `poll` und `slide` gibt es keine Teamrunde.
- `closed → reveal`: Host prüft Antworten, schreibt Ergebnisse (`apply_results`), setzt `reveal`.
- `reveal → leaderboard`: nur wenn Rangliste aktiv, sonst direkt zur nächsten Frage.
- Aufgabentyp `slide` (Infofolie) hat keinen Antwortteil: nur `question`, dann weiter.
- Der Host kann nach Neuladen an jeder Stelle weitermachen.
- **Quiz vorzeitig beenden:** Button „Quiz beenden“ am Beamer (Rückfrage „Ja, beenden“ / „Abbrechen“) → `finished`. Gezählt werden nur aufgelöste Fragen; eine laufende bzw. nur geschlossene Frage zählt nicht (`games.current_index` am Ende = letzte gespielte Frage). Danach wie am normalen Ende Podium bzw. „Das Quiz ist beendet“, auf den Handys die persönliche Zusammenfassung.
- **Einstieg bei einer späteren Frage:** Einstellung `startIndex` („Beginnen bei Frage …“ in „Spiel einrichten“); „Start“ führt direkt dorthin. Fragen davor gelten als nicht gespielt.

### 6.2 Punkte

- Grundpunkte pro Frage: `points` (Standard 1000).
- `correctness` ∈ [0, 1] kommt vom Prüf-Modul des Aufgabentyps (Teilpunkte möglich).
- **Schnelligkeit** (falls aktiv): `punkte = grundpunkte × correctness × (1 − 0,5 × response_ms / zeitlimit_ms)`.
- **Ohne Schnelligkeit:** `punkte = grundpunkte × correctness`.
- **Sicherheitsabfrage** (`confidence`):
  - `off`: keine Abfrage.
  - `ask`: SuS geben nach der Antwort sicher/unsicher/geraten an (1–3). Nur für die Auswertung, keine Auswirkung auf Punkte.
  - `stake`: Einsatz 1–3. Richtig: × (Einsatz / 2) → 0,5 / 1 / 1,5. Falsch: − Grundpunkte × (Einsatz − 1) / 4 → 0 / −0,25 / −0,5. Einsatz 1 ist risikofrei.
- **Neuabstimmung:** `revote_scoring` = `last` (nur Runde 2 zählt, Standard) oder `both` (beide Runden je zur Hälfte).
- Punkte werden immer **auf ganze Zahlen gerundet**; Gesamtpunkte nie negativ.
- Ist `scoring` ausgeschaltet (siehe 6.3), werden keine Punkte berechnet oder angezeigt; die Prüfung (`correctness`) läuft trotzdem für Rückmeldung und Auswertung.

### 6.3 Spiel-Einstellungen (`settings`)

```ts
type GameSettings = {
  scoring: boolean;              // Punkte an/aus, Standard true
  anonymity: 'off' | 'beamer' | 'full'; // Standard 'off', siehe 6.5
  speedPoints: boolean;          // Standard false (Schnelligkeit zählt nicht)
  defaultTimeLimit: number;      // Sekunden, Standard 30
  showQuestionOnDevice: boolean; // Standard true
  showLeaderboard: 'every' | 'end' | 'never'; // Standard 'end' (Rangliste nur am Ende)
  allowRevote: boolean;          // Neuabstimmung erlauben, Standard false
  revoteScoring: 'last' | 'both';
  confidence: 'off' | 'ask' | 'stake';
  allowLateJoin: boolean;        // Standard true
  nicknameMode: 'free' | 'generated' | 'roster'; // 'generated' = Zufallsnamen; 'roster' im Einzelspiel = Namen aus Kursliste
  shuffleOptions: boolean;       // Antwortreihenfolge pro Gerät mischen
  // nur Teammodus:
  teamAssignment: 'choose' | 'random' | 'roster' | 'manual';
  teamScoring: 'avg' | 'sum';    // Standard 'avg' (fair bei ungleich großen Teams)
  teamRound: boolean;            // Teamrunde (6.6), Standard false; nur im Teammodus wirksam
  teamRoundTime: number;         // Sekunden für Runde 2 der Teamrunde, Standard 45
  startIndex: number;            // Einstieg bei Frage (Index), Standard 0; nur je Spiel
};
```

- Ist `teamRound` aktiv, ist `allowRevote` überflüssig und wird ausgegraut. „Spiel einrichten“ empfiehlt dann, `speedPoints` auszuschalten.

### 6.4 Teammodus

| Zuteilung | Verhalten |
|---|---|
| `choose` | SuS wählen beim Beitreten ein Team. |
| `random` | Automatisch dem aktuell kleinsten Team zugeordnet. |
| `roster` | Lehrkraft wählt eine `team_preset`-Liste. SuS wählen beim Beitreten ihr Kürzel aus einer Liste und landen automatisch im richtigen Team. Bereits vergebene Kürzel sind ausgegraut. Spitzname = Kürzel. |
| `manual` | SuS treten ohne Team bei, Lehrkraft verteilt sie in der Lobby per Drag & Drop. |

- In allen Varianten kann die Lehrkraft in der Lobby per Drag & Drop umsortieren.
- **Einzelspiel mit Kursliste** (`nicknameMode: 'roster'`, Einzelmodus): SuS wählen ihren Namen aus einer Kursliste (`course_lists`). Vor dem Beitritt fragt das Handy „Bist du wirklich …?“ (auch bei Team-Listen). Hat jemand den falschen Namen gewählt, gibt die Lehrkraft im Spieler-Dialog einen anderen Namen der Liste; ist er vergeben, tauschen die beiden (RPC `assign_roster_name`, nur die Lehrkraft, nur Einzelspiel). Antworten und Punkte bleiben beim Gerät.
- Teampunkte: Durchschnitt (`avg`) oder Summe (`sum`) der Spielerpunkte.
- Teamnamen, -farben und -tiere sind frei wählbar; Standard siehe 5.4 (**keine** geschützten Namen aus Büchern/Filmen).
- *Später (nicht v1):* gemeinsame Teamantwort (ein Ergebnis pro Team, Einigung nötig).

### 6.5 Punkte und Anonymität

Zwei unabhängige Schalter beim Starten eines Spiels (und jederzeit in der Lobby änderbar):

**Punkte (`scoring`)**
- `true`: Punkte, Rangliste und Podium wie gewohnt.
- `false`: **keine Punkte, keine Rangliste, kein Podium.** SuS sehen nach der Auflösung nur richtig/teilweise/falsch und ggf. die Rückmeldung. Am Beamer nur Verteilung und Lösung. Geeignet für Diagnose, Wiederholung, Peer Instruction. `speedPoints`, `confidence: 'stake'` und `showLeaderboard` sind dann ausgegraut.

**Anonymität (`anonymity`)**

| Stufe | Beamer | Lehrkraft-Auswertung | Beitritt |
|---|---|---|---|
| `off` | Namen in Lobby, Rangliste, Podium | personenbezogen | Spitzname, Zufallsname oder Kürzel |
| `beamer` | **keine Namen** – Lobby zeigt nur Anzahl bzw. Tier-Avatare, Rangliste nur Teams oder ausgeblendet | personenbezogen (nur für die Lehrkraft) | wie `off` |
| `full` | keine Namen | **nur zusammengefasst** (Verteilungen, Anteile, Diagnose nach Tags), keine Einzelzeilen, kein CSV pro Person | ohne Namen: SuS erhalten automatisch einen Zufallsnamen + Tier, `roster`-Zuteilung nicht möglich |

- In `full` ist `scoring` standardmäßig aus (kann für Teampunkte eingeschaltet werden; Einzelrangliste bleibt verborgen).
- SuS sehen ihre **eigenen** Ergebnisse und die persönliche Zusammenfassung in jeder Stufe.
- Am Beamer wird die aktive Stufe dezent angezeigt (Sticker „anonym“), damit SuS wissen, dass ihre Antworten nicht öffentlich erscheinen.


### 6.6 Teamrunde (Peer Instruction im Team)

**Ziel:** Jede Frage wird zuerst **allein** beantwortet (ehrliche Diagnose für die einzelne Person) und danach **im Team** besprochen und neu beantwortet (Kooperation, Teampunkte). Vorsagen in Runde 1 lohnt sich nicht, weil nur Runde 2 Teampunkte bringt.

**Einstellung**
- `teamRound: boolean` (Standard `false`), nur im Teammodus wählbar; `teamRoundTime` in Sekunden (Standard 45).
- Gilt für alle Fragen mit richtiger Antwort; bei `poll` und `slide` gibt es keine Teamrunde.
- Ist `teamRound` aktiv, ist die manuelle Neuabstimmung (`allowRevote`) überflüssig und wird ausgegraut.

**Ablauf pro Frage**
```
question (round 1, allein) → question (round 2, Team) → closed → reveal → …
```
1. **Runde 1 – allein**
   - Zeitlimit wie bei der Frage festgelegt.
   - Handy: Sticker „Runde 1 · allein · zählt für deine Übersicht“.
   - Beamer: „Runde 1 – jede*r für sich“ und Zähler „x / y geantwortet“.
   - Eine eventuelle Sicherheitsabfrage (`confidence`) gibt es nur hier; sie bleibt auch während des Übergangs „Jetzt im Team!“ sichtbar (z. B. für die Person, die zuletzt abgegeben hat).
   - Endet, wenn die Zeit abgelaufen ist, alle geantwortet haben oder die Lehrkraft sie beendet.
2. **Automatischer Übergang**
   - Der Host startet Runde 2 ohne Klick; davor ca. 3 s Übergangsbildschirm „Jetzt im Team!“.
   - Der Host berechnet aus den Antworten von Runde 1 die **Verteilung pro Team** (ohne Angabe, was richtig ist).
3. **Runde 2 – Team**
   - Zeitlimit `teamRoundTime`.
   - Handy: Sticker „Runde 2 · im Team · zählt für euer Team“ und die **Verteilung im eigenen Team**:
     - `mc`, `truefalse`: Anzahl direkt an der jeweiligen Option. Die Zuordnung läuft über die Options-ID, damit sie bei gemischter Reihenfolge (`shuffleOptions`) in der Reihenfolge des jeweiligen Geräts stimmt.
     - `number`: eingegebene Werte, gleiche zusammengefasst (z. B. „x₁ = 2 (3×), x₁ = −2 (1×)“).
     - `pin`: Pins aller Teammitglieder blass im Graphen.
     - `order`, `match`, `categorize`, `slider`, `finderror`: „Ihr seid euch einig“ bzw. „Ihr habt x verschiedene Antworten“; bei `slider` und `finderror` zusätzlich die Werte bzw. Zeilen.
     - Keine Namen, nur Anzahlen.
   - Die eigene Antwort aus Runde 1 ist **vorausgewählt**; ein einiges Team tippt nur „Bestätigen“.
   - Wer in Runde 1 nicht geantwortet hat, kann in Runde 2 trotzdem antworten.
   - Beamer: „Runde 2 – besprecht euch im Team“, Zähler je Team (Tier-Avatar mit „3 / 6“), keine Antwortverteilung.
   - Endet, wenn die Zeit abgelaufen ist, alle Spieler aller Teams geantwortet haben oder die Lehrkraft sie beendet.
4. **Auflösung**
   - Beamer: richtige Antwort, Verteilung **Runde 1 vs. Runde 2** nebeneinander (Effekt der Diskussion), Erklärung.
   - Handy: „Runde 1 (für dich): richtig/teilweise/falsch“ und „Runde 2 (fürs Team): … + Punkte“, darunter ggf. das Feedback zur gewählten falschen Option aus Runde 1.

**Wertung**

| Runde | Persönliche Übersicht / Diagnose | Punkte / Teampunkte |
|---|---|---|
| 1 (allein) | **ja** (correctness und confidence werden gespeichert) | **nein** |
| 2 (Team) | nur als Zusatzinfo („in Runde 2 verbessert“) | **ja** (Teampunkte nach `teamScoring`, Standard Durchschnitt) |

- `correctness` wird für beide Runden berechnet und gespeichert.
- Punkte eines Spielers nur aus Runde 2; Teampunkte daraus wie bisher.
- Schnelligkeitspunkte beziehen sich auf Runde 2; bei `teamRound` empfohlen aus (Hinweis in „Spiel einrichten“).

**Datenschutz und Sicherheit**
- Die Verteilung pro Team ist **nur für Mitglieder dieses Teams lesbar** – auch nicht über die Browser-Konsole für andere Teams (eigene Tabelle mit RLS „nur eigenes Team“, siehe Abschnitt 4).
- Die Lösung bleibt bis zur Auflösung verborgen.

**Persönliche Übersicht am Spielende**
- Diagnose nach Themen (Tags) auf Basis von **Runde 1**.
- Zusätzlich „In Runde 2 verbessert“ (Runde 1 falsch, Runde 2 richtig) und bei aktiver Sicherheitsabfrage „falsch, aber sicher“.

**Auswertung für die Lehrkraft** (siehe 9): je Frage Anteil richtig in Runde 1 und 2 und Anteil Verbesserungen; je Team Wechsel falsch → richtig (und umgekehrt); Diagnose nach Tags auf Basis von Runde 1.

**Sonderfälle**
- Team mit nur einem anwesenden Mitglied: Runde 2 läuft normal; Handy: „Du bist gerade allein im Team. Prüfe deine Antwort noch einmal.“
- Beitritt während Runde 2: Teilnahme ab der nächsten Frage.
- Neu laden während einer Runde oder des Übergangs (Spieler und Host): Zustand wird vollständig wiederhergestellt, inklusive Vorauswahl und Teamverteilung.
- Neu laden des Hosts während des Übergangs löst ihn nicht doppelt aus.

**Testmodus und Tests**
- Testmodus: Simulierte Mitspieler schließen sich in Runde 2 mit einstellbarer Wahrscheinlichkeit der Mehrheit ihres Teams an oder korrigieren sich zur richtigen Antwort.
- Unit-Tests: Wertung beider Runden, Verteilung pro Team (auch bei gemischter Reihenfolge), Übersicht auf Basis von Runde 1, Kennzeichnung „verbessert“.
- RLS-Test: Kein Spieler kann die Verteilung eines fremden Teams lesen.
- Simulationsskript mit Teamrunde, Prüfung mit 4 Teams à 6 Spielern.
- E2E-Test: Quiz mit `teamRound` von der Lobby bis zum Podium.

---

## 7. Aufgabentypen

### 7.1 Gemeinsame Felder jeder Frage

```ts
type BaseQuestion = {
  id: string;                 // stabil, z. B. nanoid
  type: QuestionType;
  prompt: string;             // Aufgabentext: Markdown-light + KaTeX ($…$); KEIN HTML
  media?: GraphSpec | ImageSpec; // optional: Graph oder Bild zur Aufgabe
  timeLimit?: number | null;  // Sekunden, sonst Spiel-Standard; null = ohne Zeitlimit (Frage endet, wenn alle geantwortet haben oder die Lehrkraft beendet; keine Schnelligkeitspunkte)
  points?: number;            // Grundpunkte, Standard 1000
  tags?: string[];            // Themen, z. B. ['Symmetrie'] → Auswertung
  explanation?: string;       // wird bei der Auflösung gezeigt (KaTeX erlaubt)
};

type QuestionType =
  | 'mc' | 'truefalse' | 'order' | 'pin'
  | 'number' | 'match' | 'categorize' | 'slider' | 'finderror'
  | 'poll' | 'slide';
```

### 7.2 Gemeinsame Bausteine

```ts
// Funktionsgraph, gezeichnet mit JSXGraph; Terme in mathjs-Syntax
type GraphSpec = {
  kind: 'graph';
  viewport: [xmin: number, xmax: number, ymin: number, ymax: number];
  grid?: boolean;             // Standard true
  functions: { term: string; color?: string; label?: string; domain?: [number, number] }[];
  points?: { x: number; y: number; label?: string }[]; // zusätzlich eingezeichnete Punkte
  segments?: { from: [number, number]; to: [number, number]; color?: string; dashed?: boolean; label?: string }[]; // Strecken (auch senkrecht), höchstens 40
  polygons?: { points: [number, number][]; color?: string; fill?: boolean; label?: string }[]; // Vielecke mit 3–20 Ecken, höchstens 10
  axes?: boolean;             // Standard true; false = nur Kästchengitter (Geometrie)
};
// Gleicher Maßstab in x und y: Seitenverhältnis = Ausschnitt, Kästchen immer quadratisch.

type ImageSpec = { kind: 'image'; src: string; alt: string }; // src = Supabase Storage URL

// Inhalt, der Text ODER Graph sein kann (für Zuordnen/Kategorien)
type Content = { text?: string; graph?: GraphSpec };
```

### 7.3 Die Typen im Einzelnen

Jeder Typ ist ein **eigenes Modul** in `src/questions/<typ>/` mit:
`schema.ts` (zod), `PlayerView.tsx`, `HostView.tsx`, `RevealView.tsx`, `EditorForm.tsx`,
`publicPart.ts` (entfernt die Lösung für `public_question`), `check.ts` (Prüfung), `check.test.ts`.
Registrierung zentral in `src/questions/registry.ts`. Neue Typen dürfen nichts außerhalb ihres Ordners und der Registry ändern müssen.

**1. `mc` – Multiple Choice**
```ts
{ type: 'mc', multi: boolean, partial?: boolean,
  options: { id: string; text: string; correct: boolean; feedback?: string }[] } // 2–6 Optionen
```
- Antwort: `{ selected: string[] }`
- Prüfung: Einzelwahl = 0/1. Mehrfachwahl mit `partial`: (richtig gewählte − falsch gewählte) / Anzahl richtige, mindestens 0; ohne `partial`: alles oder nichts.
- `feedback` der gewählten falschen Option wird dem SuS bei der Auflösung angezeigt (Diagnose typischer Fehler).

**2. `truefalse` – Richtig oder falsch**
```ts
{ type: 'truefalse', correct: boolean, feedbackWrong?: string }
```
- Antwort: `{ value: boolean }`

**3. `order` – Puzzle (Reihenfolge)**
```ts
{ type: 'order', items: { id: string; text: string }[], partial?: boolean } // in richtiger Reihenfolge gespeichert
```
- Gerät zeigt die Elemente gemischt; Sortieren per Drag & Drop **und** Pfeil-Buttons (Barrierefreiheit).
- Antwort: `{ order: string[] }`
- Prüfung: alles oder nichts; mit `partial`: Anteil der Elemente an richtiger Position.

**4. `pin` – Antwort anpinnen**
```ts
{ type: 'pin',
  board: GraphSpec | ImageSpec,
  targets: { x: number; y: number; dx: number; dy: number; label?: string }[], // Toleranz-Ellipse
  maxPins: number,             // wie viele Pins gesetzt werden dürfen
  showPinCount?: boolean }     // Hinweis „Setze 2 Punkte“
```
- Bei `graph` sind x/y Koordinaten im Koordinatensystem; bei `image` relative Werte 0..1.
- Pins setzen per Tippen, verschieben per Ziehen, entfernen per erneutem Tippen.
- Am Handy: Zoom-Lupe beim Setzen bzw. ausreichend große Darstellung.
- Antwort: `{ pins: { x: number; y: number }[] }`
- Prüfung: Jedes Ziel wird höchstens einem Pin zugeordnet (nächster Pin innerhalb der Ellipse, gierig nach Abstand). correctness = (getroffene Ziele − überzählige falsche Pins) / Anzahl Ziele, mindestens 0.
- Beispiel: Alle Hoch- und Tiefpunkte von $f(x)=x^4-2x^2$ anpinnen.

**5. `number` – Zahleneingabe**
```ts
{ type: 'number',
  fields: { label: string; kind: 'number' | 'point' }[], // z. B. [{label:'x₁'},{label:'x₂'}] oder [{label:'H', kind:'point'}]
  solution: (number | [number, number])[],
  tolerance?: number,          // absolute Toleranz, Standard 0.01
  unordered?: boolean,         // Reihenfolge egal (z. B. Nullstellen)
  allowNone?: boolean }        // Button „keine Lösung“ (z. B. negative Diskriminante)
```
- Eingabe akzeptiert: Komma oder Punkt, Brüche `3/4`, Minuszeichen (auch Unicode-Minus), Leerzeichen; Punkte als `(2|0)`, `(2;0)`, `2|0`.
- Eigene, getestete Parser-Funktion in `src/core/parseNumber.ts` (umfangreiche Unit-Tests).
- Am Handy: eigene Bildschirm-Tastatur mit Ziffern, `,`, `/`, `−`, `|` (vermeidet Tastatur-Chaos).
- Antwort: `{ values: (number | [number, number])[] }` oder `{ none: true }`
- Prüfung: Anteil korrekt gefüllter Felder (bei `unordered` als Multimenge verglichen).

**6. `match` – Zuordnen**
```ts
{ type: 'match', pairs: { left: Content; right: Content }[], partial?: boolean } // 2–6 Paare
```
- Bedienung touchfreundlich: links antippen, dann rechts antippen (Linie wird gezeichnet); kein Freihand-Ziehen nötig.
- Antwort: `{ pairs: [leftIndex, rightIndex][] }`
- Prüfung: Anteil richtiger Paare (bzw. alles oder nichts).
- Beispiel: Funktionsterm ↔ Graph, Term ↔ Grenzverhalten.

**7. `categorize` – In Kategorien sortieren**
```ts
{ type: 'categorize',
  categories: { id: string; label: string }[],      // 2–4
  items: { id: string; content: Content; category: string }[] } // 3–8
```
- Bedienung: Element antippen, dann Kategorie antippen (alternativ Drag & Drop).
- Antwort: `{ assignment: Record<itemId, categoryId> }`
- Prüfung: Anteil richtig einsortierter Elemente.
- Beispiel: Funktionen nach „achsensymmetrisch / punktsymmetrisch / keine Symmetrie“.

**8. `slider` – Schieberegler**
```ts
{ type: 'slider', min: number, max: number, step: number,
  solution: number, tolerance: number,
  liveGraph?: GraphSpec & { parameter: string } } // Term enthält den Parameter, z. B. 'a*x^3 - 2*x'
```
- Optional zeigt das Gerät live den Graphen zum eingestellten Wert (Zielpunkte über `points`).
- Antwort: `{ value: number }`
- Prüfung: 1 innerhalb der Toleranz, sonst optional linear abfallend bis 0 bei doppelter Toleranz.
- Beispiel: „Stelle $a$ so ein, dass der Graph durch $P(2\mid 4)$ verläuft.“

**9. `finderror` – Fehler finden**
```ts
{ type: 'finderror',
  lines: { text: string; feedback?: string }[],  // Rechnung Zeile für Zeile (KaTeX)
  errorLine: number }                              // Index der ersten fehlerhaften Zeile
```
- Bedienung: fehlerhafte Zeile antippen.
- Antwort: `{ line: number }`
- Prüfung: 0/1; `feedback` der getippten Zeile wird angezeigt.
- Beispiel: Fehler in einer Nullstellenberechnung mit Ausklammern (x = 0 vergessen).

**10. `poll` – Umfrage / Stimmungsbild**
```ts
{ type: 'poll', options: { id: string; text: string }[], multi?: boolean }
```
- Keine richtige Antwort, keine Punkte. Ergebnis als Verteilung am Beamer.
- Beispiel: Selbsteinschätzung „Wie sicher fühlst du dich bei Symmetrie?“

**11. `slide` – Infofolie**
```ts
{ type: 'slide', title?: string } // prompt = Inhalt, media optional
```
- Keine Antwort; für Zwischenüberschriften, Merksätze, Erklärungen.

### 7.4 Didaktischer Nutzen (Begründung für die Typenwahl)

| Typ | Mathematischer Mehrwert | Beispiel ganzrationale Funktionen |
|---|---|---|
| mc | Schnelle Überprüfung; Distraktoren mit Rückmeldung decken **typische Fehlvorstellungen** auf | Grenzverhalten von $-2x^5+x^2$ |
| truefalse | Aussagen beurteilen, Begriffe sichern | „Jede Funktion 3. Grades hat 3 Nullstellen.“ |
| order | Lösungsverfahren strukturieren | Schritte der Nullstellenberechnung ordnen |
| pin | **Graphisches Ablesen** statt Raten; Verknüpfung Begriff ↔ Darstellung | Hoch-/Tiefpunkte, Nullstellen, y-Achsenabschnitt anpinnen |
| number | Echtes Rechnen statt Auswählen; Brüche und Punkte möglich | Nullstellen von $x^3-4x$ |
| match | **Darstellungswechsel** Term ↔ Graph | Vier Terme vier Graphen zuordnen |
| categorize | Klassifizieren nach Eigenschaften, Begründen fördern | Nach Symmetrie sortieren |
| slider | Parameter-Einfluss erkunden, funktionales Denken | Streckfaktor $a$ einstellen |
| finderror | Fehleranalyse, kritisches Prüfen von Rechnungen | Fehler in pq-Formel-Rechnung |
| poll | Selbsteinschätzung, Metakognition, Peer Instruction | Sicherheit vor der Klausur |
| slide | Strukturierung, Merksätze | Merkkasten Grenzverhalten |

### 7.5 Live-Vorschau und Testmodus (im Editor)

- **Vorschau:** Neben dem Editor wird die aktuelle Frage live gerendert; umschaltbar zwischen Beamer-Ansicht (16:9) und Handy-Ansicht (375 × 812). Änderungen erscheinen sofort.
- **Testmodus:** Startet das Quiz komplett im Browser über `localBackend.ts` (keine Datenbank, keine PIN, nichts wird gespeichert).
  - Beamer- und Handy-Ansicht nebeneinander; die Lehrkraft beantwortet selbst als SuS.
  - **Simulierte Mitspieler:** Anzahl (0–30) und Trefferquote (z. B. 60 %) einstellbar. Sie antworten zufällig verteilt über das Zeitfenster, Fehlantworten bevorzugt mit Distraktoren, damit Verteilung, Neuabstimmung, Rangliste und Podium realistisch aussehen.
  - Alle Spiel-Einstellungen (Teams, Punkte aus, Anonymität …) lassen sich im Testmodus ausprobieren.
  - Springen zu einer beliebigen Frage, Zeit anhalten.
- Zweck: Fragen prüfen (Lösung, Toleranzen, Pin-Ziele, Darstellung am Handy), bevor sie im Unterricht laufen.

---

## 8. Quiz-Dateiformat (Import/Export)

```json
{
  "format": "quizel",
  "version": 1,
  "title": "Ganzrationale Funktionen – Wiederholung",
  "description": "EF, vor der Klausur",
  "tags": ["EF", "ganzrationale Funktionen"],
  "settings": { "speedPoints": false, "defaultTimeLimit": 45 },
  "questions": [
    {
      "id": "q1",
      "type": "mc",
      "prompt": "Wie verhält sich $f(x)=-2x^5+x^2$ für $x \\to +\\infty$?",
      "multi": false,
      "tags": ["Grenzverhalten"],
      "options": [
        { "id": "a", "text": "$f(x) \\to +\\infty$", "correct": false,
          "feedback": "Achte auf das Vorzeichen des Leitkoeffizienten." },
        { "id": "b", "text": "$f(x) \\to -\\infty$", "correct": true },
        { "id": "c", "text": "$f(x) \\to 0$", "correct": false,
          "feedback": "Bei ganzrationalen Funktionen (Grad ≥ 1) gehen die Werte nie gegen 0." }
      ],
      "explanation": "Entscheidend ist der Summand mit dem höchsten Exponenten: $-2x^5$."
    },
    {
      "id": "q2",
      "type": "pin",
      "prompt": "Setze alle Extrempunkte von $f(x)=x^4-2x^2$.",
      "tags": ["charakteristische Punkte"],
      "board": { "kind": "graph", "viewport": [-3, 3, -2, 4],
                 "functions": [{ "term": "x^4 - 2*x^2" }] },
      "targets": [
        { "x": -1, "y": -1, "dx": 0.25, "dy": 0.3 },
        { "x":  0, "y":  0, "dx": 0.25, "dy": 0.3 },
        { "x":  1, "y": -1, "dx": 0.25, "dy": 0.3 }
      ],
      "maxPins": 4
    }
  ]
}
```

- Import validiert mit zod und zeigt **verständliche deutsche Fehlermeldungen** (Frage-Nr., Feld, Problem).
- Export erzeugt genau dieses Format (Quizze können so auch mit einer KI erstellt und importiert werden).
- **Anleitung für KI-Assistenten:** `quizzes/KI-ANLEITUNG.md` beschreibt das Format vollständig (alle Typen, Grenzen, Standard-Einstellungen, Schlagwörter Klasse/Fach/Thema). Sie ist in der Bibliothek herunterladbar; ein Test prüft alle JSON-Beispiele darin mit dem Import-Schema. Bei Änderungen an Schemas die Anleitung mit anpassen.
- Beispiel-Quizze für jeden Aufgabentyp liegen in `quizzes/examples/`.

---

## 9. Auswertung

- Pro Spiel: Tabelle Spieler × Fragen (correctness, Punkte, Zeit, Sicherheit). Automatisch übernommene Antworten (letzter Stand, nicht abgeschickt) sind mit `*` gekennzeichnet, im CSV Spalte „automatisch übernommen“.
- Pro Frage: Verteilung, Anteil richtig, häufigste falsche Option (mit Feedback-Text = typischer Fehler).
- Pro Tag/Thema: Anteil richtig im Kurs → „Diagnose-Übersicht“ (Ampel).
- Bei Sicherheitsabfrage: Matrix richtig/falsch × sicher/unsicher („falsch und sicher“ = Fehlvorstellung, hervorheben).
- Export als CSV (Trennzeichen `;`, UTF-8 mit BOM für Excel).
- Bei `anonymity: 'full'` nur zusammengefasste Auswertung und zusammengefasster Export (siehe 6.5).
- Nicht gespielte Fragen (Einstieg später, vorzeitig beendet) zählen nirgends (Auswertung, CSV, Diagnose, persönliche Zusammenfassung); die Auswertung nennt sie („Nicht gespielt: Fragen 1–3“).
- **Mit Teamrunde (6.6):**
  - Pro Frage: Anteil richtig in Runde 1 und Runde 2 sowie Anteil der Verbesserungen (Runde 1 falsch → Runde 2 richtig).
  - Pro Team: Anzahl der Mitglieder, die von Runde 1 zu Runde 2 von falsch zu richtig bzw. von richtig zu falsch gewechselt sind.
  - Diagnose nach Tags, Tabelle Spieler × Fragen und Matrix zur Sicherheitsabfrage auf Basis von Runde 1; Punkte stammen aus Runde 2.
  - CSV mit getrennten Spalten für Runde 1 und Runde 2.

---

## 10. Datenschutz und Sicherheit

- Supabase-Projekt in der Region **Frankfurt**.
- Von SuS werden nur gespeichert: Spitzname/Kürzel, Team, Antworten, Zeitstempel. Keine Klarnamen erforderlich, keine E-Mail, keine IP-Speicherung durch die App.
- Spitznamen: Länge 2–20 Zeichen, einfache Sperrliste, Lehrkraft kann umbenennen/entfernen. Option „Zufallsnamen“ (z. B. „Schlauer Igel“).
- Automatische Löschung nach 14 Tagen (siehe 4.3).
- Anonymitätsstufen für sensible Abfragen (siehe 6.5).
- Schriften und alle Bibliotheken werden mit der App ausgeliefert; **keine externen CDNs**, keine Tracking- oder Analyse-Dienste.
- Im Frontend **nur** die öffentliche Supabase-URL und der `anon`-Schlüssel. Der `service_role`-Schlüssel kommt **nie** ins Repository oder ins Frontend.
- Lösungen gelangen nie auf SuS-Geräte, bevor aufgelöst wird (`publicPart.ts` je Typ + Test).
- Texte werden nie als HTML gerendert (nur Markdown-light + KaTeX, sauber escaped).

---

## 11. Projektstruktur

```
/
├─ CLAUDE.md
├─ README.md                    # Einrichtung, Deployment, Bedienung (kurz)
├─ .github/workflows/deploy.yml # Build + Upload zu All-Inkl (FTPS), GitHub Pages als Übergang
├─ site/                       # Startseite pausenbrot.net (Impressum, Datenschutz), eigener Build
├─ supabase/
│  ├─ migrations/               # nur neue Dateien hinzufügen
│  └─ seed.sql
├─ quizzes/examples/            # Beispiel-Quizze (JSON)
├─ scripts/simulate-players.ts  # Lasttest: N simulierte SuS treten bei und antworten
├─ src/
│  ├─ styles/                   # tokens.css, global.css (Punkteraster, Schriften)
│  ├─ app/                      # Router, Layout, Auth-Kontext
│  ├─ host/                     # Bibliothek, Editor, Spiel einrichten, Host-Ansicht, Auswertung
│  ├─ player/                   # Beitritt, Spielansicht
│  ├─ questions/
│  │  ├─ registry.ts
│  │  ├─ mc/ truefalse/ order/ pin/ number/ match/ categorize/ slider/ finderror/ poll/ slide/
│  ├─ core/                     # types.ts, scoring.ts, parseNumber.ts, gameState.ts, quizSchema.ts
│  ├─ math/                     # <MathText/> (KaTeX), <Graph/> (JSXGraph), Term-Auswertung (mathjs)
│  ├─ lib/                      # supabase.ts, gameBackend.ts, localBackend.ts
│  └─ ui/                       # gemeinsame Komponenten (Button, Card, Sticker …), animals/
└─ tests/e2e/                   # Playwright
```

---

## 12. Tests

- **Unit (vitest):** Jedes `check.ts` und jedes `publicPart.ts`, `parseNumber.ts`, `scoring.ts`. Grenzfälle ausdrücklich testen (z. B. `"0,5"`, `"1/2"`, `"−3"`, `"(2|0)"`, ungeordnete Nullstellen, doppelte Werte, Pins am Toleranzrand, überzählige Pins).
- **RLS-Tests:** Skript, das als anonymer SuS prüft, dass `quizzes`, fremde `answers` und `roster` nicht lesbar sind und `answers` nicht direkt beschreibbar ist.
- **E2E (Playwright, `npm run test:e2e`, auch in CI):** Host + 3 SuS spielen das Quiz `quizzes/examples/alle-aufgabentypen.json` mit allen Aufgabentypen komplett durch. Läuft ohne Datenbank über die Testseite `e2e.html` (nur im Entwicklungsserver): LocalGameServer im Speicher, Beamer und Handys als iframes.
- **Last (`npm run simulate -- --pin 123456 --players 30`):** 30 simulierte SuS treten bei und antworten zufällig; keine Fehler, Zähler und Punkte stimmen.
- **Manuelle Checkliste** (in README): iPhone Safari, Android Chrome, Tablet; Bildschirm sperren und entsperren mitten in einer Frage; Seite neu laden; Schul-WLAN.

---

## 13. Etappen (Reihenfolge einhalten)

Jede Etappe endet mit: Tests grün, manuell geprüft, Git-Commit, Status in dieser Datei aktualisiert.

**Etappe 0 – Einrichtung**
Vite/React/TS, Lint/Format, vitest, Supabase-Client, HashRouter, GitHub-Actions-Deployment.
Design-Tokens, Schriften, Grundkomponenten (Button, Card, Input, Sticker), Punkteraster und Style-Guide-Seite.
*Fertig, wenn:* Die App ist auf GitHub Pages erreichbar, kann `server_now()` abfragen, und `#/styleguide` zeigt alle Grundkomponenten im Soft-Brutalism-Stil.

**Etappe 1 – Datenmodell und Anmeldung**
Migrationen (Abschnitt 4), RLS, RPCs, Login Lehrkraft, anonyme Anmeldung SuS, Aufräum-Job.
*Fertig, wenn:* RLS-Tests grün; Lehrkraft kann sich anmelden.

**Etappe 2 – Grundversion Einzelmodus**
JSON-Import, Bibliothek, Spiel erstellen, Lobby mit QR/PIN, Beitritt, Typen `mc` und `truefalse`, vollständiger Ablauf bis Podium, SuS-Ansichten. Schalter `scoring` und `anonymity` (6.5). Spiellogik als reine Funktionen (3.2a).
*Fertig, wenn:* Ein Quiz läuft mit 3 echten Geräten fehlerfrei von Lobby bis Podium – mit und ohne Punkte, in allen drei Anonymitätsstufen.

**Etappe 3 – Robustheit**
Wiedereinstieg (SuS und Host), Zeitsynchronisation, späte Beitritte, Spieler entfernen/umbenennen, Zufallsnamen, Simulationsskript.
*Fertig, wenn:* Simulation mit 30 Spielern fehlerfrei; Neuladen mitten in einer Frage funktioniert auf beiden Seiten.

**Etappe 4 – Mathe-Grundlagen und erste Mathe-Typen**
`<MathText/>`, `<Graph/>`, `number` (inkl. Punkte, „keine Lösung“, eigene Tastatur), `pin` (Graph und Bild), `order`.
*Fertig, wenn:* Beispiel-Quiz mit diesen Typen läuft auf iPhone und Android gut bedienbar.

**Etappe 5 – Teammodus**
Team-Listen, vier Zuteilungsarten, Drag & Drop in der Lobby, Teampunkte, Team-Rangliste und -Podium, Tier-Piktogramme und Zufallsnamen (5.4).
*Fertig, wenn:* 4 Teams à 6 (Simulation) mit `roster`-Zuteilung laufen korrekt.

**Etappe 6 – Weitere Aufgabentypen**
`match`, `categorize`, `slider`, `finderror`, `poll`, `slide`; Durchlauf-Test (E2E) mit allen Typen.
*Fertig, wenn:* Alle 11 Typen im E2E-Test.

**Etappe 7 – Editor und Auswertung**
Editor im Browser mit Live-Vorschau und Testmodus inkl. simulierter Mitspieler (7.5), Bild-Upload, Duplizieren/Sortieren von Fragen, Auswertungsseite (Abschnitt 9), CSV-Export, Spiele löschen.
*Fertig, wenn:* Ein neues Quiz lässt sich ohne JSON komplett im Browser erstellen.

**Etappe 8 – später, NICHT jetzt bauen:** Zusatzmodul „Bushaltestelle“ für Übungsphasen (SuS melden fertige Aufgaben, finden Vergleichspartner, Punkte für Teams). Die Architektur (Spiele, Teams, Spieler, Punkte) so anlegen, dass dieses Modul später darauf aufbauen kann.

**Spätere Erweiterung – Peer Instruction (zurückgestellt, NICHT jetzt bauen):** Status `closed` mit „Neu abstimmen“ (Runde 2, Taste `R`, Sticker „Neu abstimmen“, Auflösung Runde 1 vs. Runde 2, `revoteScoring`) sowie Einsatz (`confidence: 'stake'`, Punkte siehe 6.2). Datenmodell (`games.round`, `answers.round`, `answers.confidence`) und Einstellungen (`allowRevote`, `revoteScoring`) sind schon angelegt; bis dahin bietet „Spiel einrichten“ diese Schalter nicht an. Die Sicherheitsabfrage `confidence: 'ask'` (nur Auswertung) ist mit der Teamrunde (6.6) gebaut und nicht mehr zurückgestellt.

---

## 14. Arbeitsregeln für Claude Code

1. Immer nur die **aktuelle Etappe** bearbeiten. Vor größeren Schritten einen kurzen Plan vorlegen und auf Freigabe warten.
2. Kleine, nachvollziehbare Änderungen; nach jeder Funktion Tests laufen lassen.
3. Code und Bezeichner auf Englisch, UI-Texte auf Deutsch, Kommentare kurz (Deutsch oder Englisch).
4. Keine neuen Abhängigkeiten ohne Rückfrage (außer den in Abschnitt 2 genannten).
5. Schema nur über neue Migrationen ändern. Keine Geheimnisse ins Repository.
6. Neue Aufgabentypen ausschließlich über das Modulsystem in `src/questions/`.
7. Bei Unklarheiten in dieser Spezifikation nachfragen statt raten.
8. Nach Abschluss einer Etappe: „Projektstatus“ unten aktualisieren und Commit mit aussagekräftiger Nachricht.

---

## 15. Offene Entscheidungen

- [ ] Endgültiger Projektname (Arbeitstitel: Quizel)

Entschieden:
- [x] Stil: Soft Brutalism mit matten Pastelltönen Gelb, Rot, Blau, Grün (5.3)
- [x] Styling: CSS Modules
- [x] Login Lehrkraft: E-Mail + Passwort
- [x] Standard-Teams: süße Tier-Piktogramme (5.4)
- [x] Testmodus mit simulierten Mitspielern im Editor (7.5)
- [x] Punkte an/aus und drei Anonymitätsstufen (6.5)

---

## 16. Projektstatus

| Etappe | Status | Notizen |
|---|---|---|
| 0 Einrichtung | fertig (2026-12-08) | Vite 8/React 19/TS 7, oxlint statt ESLint, Prettier, vitest; Tokens, Grundkomponenten, `#/styleguide`; Migration `server_now()` eingespielt und live geprüft; Deploy auf GitHub Pages läuft. Antwortoptionen E/F: `--red-soft` + Stern, `--blue-soft` + Sechseck. |
| 1 Datenmodell & Anmeldung | fertig (2026-12-09) | Migrationen eingespielt, RLS-Prüfung am echten Projekt bestanden, Login der Lehrkraft geprüft. Migrationen (Tabellen, RLS, RPCs, Realtime, Aufräum-Job mit pg_cron); 84 lokale DB-Tests (`npm run test:db`, auch in CI); Live-Prüfung `npm run test:rls` bzw. Workflow „RLS-Prüfung“. Ergänzungen: `players.avatar`, `start_phase(…, p_fields)` setzt öffentliche Frage/Auflösung atomar, `create_game`-Team-Setup im team_presets-Format bzw. `{codes}`; Hilfsfunktionen im nicht veröffentlichten Schema `private`; Lehrkraft-Freigabeliste `private.teachers` (Registrierungen müssen für anonyme SuS an bleiben). Login per E-Mail/Passwort inkl. „Passwort vergessen“ (Implicit-Flow, Token werden vor dem HashRouter verarbeitet). |
| 2 Grundversion Einzelmodus | fertig (2026-12-09) | Mit 3 Geräten geprüft (mit/ohne Punkte, alle Anonymitätsstufen). Spiellogik rein in `core/` (`gameFlow`, `hostFlow`, `scoring`, `settings`, `summary`), `localBackend.ts` + `gameBackend.ts`; Registry geteilt in `logicRegistry.ts` (ohne React) und `registry.ts` (mit Ansichten). Bibliothek mit JSON-Import/Export, Spiel einrichten, Beamer-Ansicht (QR, Countdown, automatisches Schließen, Verteilung, Auflösung, Rangliste, Podium), Beitritt und Spielansicht am Handy mit Zusammenfassung nach Tags. Zusätzlich: Migration mit ausdrücklichen Tabellenrechten (neuere Supabase-Projekte vergeben keine Standardrechte); Nachladen alle 2,5 s (SuS) bzw. 4 s (Host) als Rückfall zu Realtime; Lehrkraft- und Spielseiten werden erst bei Bedarf geladen. `katex`, `zod`, `qrcode` ergänzt. |
| 3 Robustheit | fertig (2026-12-09) | Lasttest mit 30 Spielern am echten Projekt und Neuladen mitten in einer Frage (Beamer und Handy) geprüft. Spieler entfernen/umbenennen (in der Lobby Entfernte dürfen mit neuem Namen neu beitreten, danach gesperrt), laufende Spiele in der Bibliothek, Uhrabgleich, Zufallsnamen, verspätete ältere Spielstände werden ignoriert (`core/gameOrder.ts`). Lasttest `npm run simulate` bzw. Workflow „Lasttest (simulierte Spieler)“, Simulation in `src/lib/simulation.ts` (Test mit 30 Spielern am LocalGameServer), Zufallsantworten je Typ über `randomAnswer`. |
| 4 Mathe-Typen I | fertig (2026-12-09) | Auf iPhone und Android geprüft. `<MathText/>`, `<Graph/>` (JSXGraph, lazy geladen, Overlay-Ebene), Term-Prüfung mit mathjs, Medien neben dem Antwortbereich am Beamer. Typen `number` (Zahlen, Brüche, Punkte, „keine Lösung“, eigene Tastatur am Handy, Eingabefeld am Computer), `pin` (Graph und Bild, Fadenkreuz mit Koordinatenanzeige statt Lupe, Punktwolke am Beamer) und `order` (@dnd-kit und Pfeil-Buttons). Buttons gelb als Hauptfarbe, Blau als Akzent, Logo auf jeder Seite. `jsxgraph`, `mathjs`, `@dnd-kit` ergänzt. |
| 5 Teammodus | fertig (2026-12-09) | Teil A: 16 Tier-Piktogramme (`src/ui/animals/`), Zufallsnamen mit allen 16 Tieren (Migration), Avatare in Lobby, Rangliste, Podium und am Handy. Teil B: Team-Listen `#/host/teams` (Teams mit Tier, Farbe, Kürzeln), „Spiel einrichten“ mit Einzel/Team, vier Zuteilungsarten, Teams bearbeiten, Teampunkte; Einzelspiel mit Kürzel-Liste; `create_game` bekommt das Team-Setup (`core/teams.ts`). Teil C: Beitritt am Handy je Zuteilung (Team-Kacheln, Kürzel-Raster mit vergebenen Kürzeln ausgegraut, Hinweise bei zufällig/von Hand), „Du bist in Team …“ bzw. „Warte auf Zuteilung“, Beamer-Lobby nach Teams mit Drag & Drop (@dnd-kit) und Team-Auswahl im Spieler-Dialog, Rückfrage beim Start, wenn jemand ohne Team ist. Teil D: Team-Rangliste (alle Teams, Teamfarbe) und Team-Podium am Beamer – auch bei Anonymität, da ohne Personennamen; Teampunkte in `core/scoring.ts` wie `apply_results` (⌀ bzw. Summe aktiver Mitglieder); am Handy Team-Platz plus eigene Platzierung; Simulation unterstützt „SuS wählen“ und Team-/Kürzel-Listen und vergleicht Teampunkte der Datenbank mit der Rangliste (Test 4 Teams à 6 mit Team-Liste am LocalGameServer). Lasttest 4 × 6 mit Team-Liste am echten Projekt bestanden. Zusätzlich: animierter Zwischenstand (Stand vor der Frage aus Gesamtpunkten minus Punkte der Frage, `hostFlow.previousScores`) und Podium mit Einblendung 3 – 2 – 1 – Rest (`host/game/AnimatedRanking.tsx`). |
| 6 Weitere Typen | fertig (2026-12-09) | Teil A: Typen `slide` (Infofolie mit Titel, Beamer ohne Countdown/Zähler, Handy „Schau zum Beamer“), `poll` (Einfach-/Mehrfachwahl, nur Verteilung, keine Punkte, zählt nicht in die Zusammenfassung) und `finderror` (Zeile antippen und abgeben, Rückmeldung der getippten Zeile, Verteilung je Zeile mit Zeilennummer); Beispiel `quizzes/examples/infofolie-umfrage-fehler.json`. Teil B: `match` (links antippen, dann rechts – oder umgekehrt; Linien zwischen den Spalten, Inhalte Text und/oder Graph; Beamer zeigt beide Seiten als Reihen 1–n und A–…, danach je linkem Element die gewählten Buchstaben), `categorize` (Element antippen, dann Kategorie; Zurücklegen; Verteilung je Element) und `slider` (Regler mit −/+, optional Live-Graph mit Parameter, Histogramm der Werte, Lösungsbereich grün, Teilpunkte linear bis zur doppelten Toleranz). Öffentliche Reihenfolge rechts bzw. der Elemente nach Inhalt sortiert, damit sie nichts über die Lösung verrät. Graphen, die beim Anlegen 0 px groß waren, werden nach dem Vergrößern neu skaliert. Beispiel `quizzes/examples/darstellungswechsel.json`. Nachträge: Zuordnen und Kategorien zusätzlich per Drag & Drop (am Handy kurz halten und ziehen, Wischen scrollt weiter; `shared/dragSensors.ts`); lange Quiz-Titel beim Beitritt verkleinern sich automatisch (`ui/FitTitle`), Überschriften brechen lange Wörter um statt überzustehen. Zuordnen: linke und rechte Karten zeilenweise im gemeinsamen Raster, jeweils mittig auf gleicher Höhe. Verteilung bei Zuordnen/Kategorien als Tabelle (Spalten = Wahlen, Zeilen = Elemente): Zelle je nach Stimmenanteil kräftiger und größer, meiste Stimmen hervorgehoben, 0 blass; Prozent unter der Zahl. Eigene falsche Wahl bei der Auflösung pastellrot mit ✗ (alle Typen mit Verteilung; Umfrage bleibt blau). Beamer scrollt nie: Seite genau eine Bildschirmhöhe, Inhalt wird bei Bedarf gleichmäßig verkleinert (`host/game/FitStage.tsx`, Lobby ausgenommen wegen Drag & Drop). Kategorien am Beamer als gleich große Boxen. Einheitliches Farbschema der Antwortkacheln (weiße Kachel, gelber Buchstabe, eigene Wahl blau mit ✓-Abzeichen); eigene richtige Wahl bei der Auflösung pastellgrün mit „✓ deine Wahl“. Teil D: Durchlauf-Test mit Playwright (`tests/e2e/`, `npm run test:e2e`, eigener CI-Job, Deploy wartet darauf): Beamer + 3 SuS spielen alle 11 Typen mit richtigen, teilweise richtigen, falschen und fehlenden Antworten bis zum Podium; geprüft werden u. a. Ergebnis am Handy, Rückmeldungen, „deine Wahl“, Rangfolge und dass vor dem Auflösen keine Lösung in der öffentlichen Frage steht. Testseite `e2e.html` + `src/e2e/main.tsx` (nur Entwicklungsserver, nicht im Build). Peer Instruction (Neuabstimmung, Sicherheitsabfrage/Einsatz) auf eine spätere Erweiterung verschoben (siehe 13). `@playwright/test` ergänzt. |
| 7 Editor & Auswertung | in Arbeit | Teil A (Editor-Grundgerüst): `#/host/quiz/:id` mit automatischem Speichern (ca. 1 s nach der letzten Änderung, Statusanzeige, Warnung beim Verlassen), Titel/Beschreibung/Schlagwörter/Standard-Einstellungen, Fragenliste (Typ-Auswahl, Duplizieren, Löschen, Sortieren per Drag & Drop und Pfeilen), gemeinsame Felder (Aufgabentext, Zeit, Punkte, Themen, Erklärung, Graph oder Bild-URL), Graph-Felder mit Term-Prüfung, Live-Vorschau im iframe (`#/preview`, Beamer 16:9 / Handy 375 × 812, Moment Frage/Verteilung/Auflösung mit 24 Beispiel-Antworten, Handy-Vorschau beantwortbar), Prüfung mit deutschen Fehlermeldungen je Frage, „Spiel starten“ erst ohne Probleme. Entwürfe dürfen unvollständig gespeichert werden. Formulare für `mc`, `truefalse`, `poll`, `slide`. Bibliothek: „Neues Quiz“, „Bearbeiten“, „Duplizieren“. Jeder Typ hat `description` und `template`. Teil B: Formulare für alle übrigen Typen – `order` (Schritte in richtiger Reihenfolge), `finderror` (Fehlerzeile markieren, wandert beim Verschieben mit; Rückmeldung je Zeile), `number` (Felder Zahl/Punkt mit Lösung, Toleranz, Reihenfolge egal, „keine Lösung“), `slider` (Bereich, Lösung, Toleranz, Teilpunkte, Live-Graph mit Parameter), `match` und `categorize` (Inhalt Text und/oder Graph, `shared/editor/ContentFields`; Kategorie je Element wählen), `pin` (Brett Graph oder Bild, Ziele per Klick setzen und ziehen, auf ein rundes Raster eingerastet, Toleranz-Ellipsen, Werte auch als Zahlen; `maxPins` wächst mit). Damit lässt sich jedes Quiz ohne JSON bearbeiten. Teil C: Testmodus `#/host/quiz/:id/test` (Button „Testen“ im Editor): gleiche Einrichtung wie „Spiel einrichten“ (`host/setup/GameSetupForm.tsx`, Einzel/Team, Zuteilung, Punkte, Anonymität …) plus Anzahl simulierter Mitspieler (0–30) und Trefferquote; läuft komplett im Browser am LocalGameServer (`host/test/testRun.ts`), nichts wird gespeichert. Beamer und eigenes Handy nebeneinander als skalierte iframes (eigene Seite `testmode.html`, da Beitritt/Spielansicht einen eigenen Router brauchen); Simulierte antworten über das Zeitfenster verteilt, Fehlantworten über `sampleAnswer` bevorzugt typische Fehler. Zu beliebiger Frage springen (Antworten dieser Frage werden verworfen), Zeit anhalten/fortsetzen, neu starten, zurück zu den Einstellungen. Nachtrag: „x / y geantwortet“ und darunter der Countdown stehen am Beamer fest oben rechts unter der PIN, außerhalb des skalierten Inhalts; der Zähler-Kasten hat feste Breite (bis „99 / 99“). Teil D: Bild-Upload im Editor (Bild zur Aufgabe und Bild-Brett bei „Anpinnen“) – vorerst nur für einzeln freigeschaltete Lehrkräfte (`private.teachers.can_upload_images`, RPC `can_upload_images()`); öffentlicher Bucket `quiz-images` (2 MB je Datei, nur JPEG/PNG/WebP, kein SVG), Pfad `<user_id>/<uuid>.webp`, Hochladen/Löschen nur im eigenen Ordner; Bilder werden im Browser auf höchstens 1600 px verkleinert und als WebP gespeichert (Free-Plan: 1 GB Speicher, 5 GB Datenverkehr im Monat). Bibliothek: „Speicher für Bilder“ (Verbrauch von 1 GB, RPCs `storage_used_bytes()`/`my_images()`) und „Nicht verwendete Bilder löschen“ (nur eigene Bilder, die in keinem eigenen Quiz vorkommen und älter als 1 h sind; `core/images.ts`). Workflow „Supabase wach halten“ fragt alle 3 Tage `server_now()` ab (Free-Projekte pausieren nach 7 Tagen ohne Aktivität). Teil E: Fragen-Schnappschuss je Spiel in eigener Tabelle `game_questions` (nur für die Besitzerin lesbar, da SuS die `games`-Zeile lesen dürfen; Trigger beim Anlegen des Spiels, ältere Spiele nachgetragen) – Beamer und Auswertung nutzen ihn, spätere Änderungen am Quiz verändern laufende/vergangene Spiele nicht. Auswertung `#/host/game/:id/results` (`core/results.ts`, rein): Diagnose nach Themen mit Ampel (ab 75 % sicher, ab 50 % teilweise, sonst Förderbedarf; Farbe + Symbol + Text), je Frage Anteil richtig (keine Antwort zählt als falsch), ⌀ Zeit, häufigster Fehler (häufigste Rückmeldung falscher Antworten) und aufklappbar Verteilung/Lösung, Tabelle Personen × Fragen (✓/½/✗/–). CSV (`core/csv.ts`, `;`, UTF-8 mit BOM, Dezimalkomma, Schutz vor Formeln): „Übersicht“ (Fragen + Themen) und „je Person“; bei `anonymity: 'full'` nur Übersicht, keine Personentabelle. Vergangene Spiele `#/host/games` (Bibliothek → „Vergangene Spiele“): Auswertung, Zum Beamer (laufend), Löschen mit Rückfrage; Beamer bietet am Ende „Zur Auswertung“. Sicherheits-Matrix (9) folgt mit Peer Instruction. Nachtrag: KI-Anleitung `quizzes/KI-ANLEITUNG.md` (Quiz per KI erstellen, nur Thema/Klasse/Anzahl nennen; Standard: Punkte ohne Schnelligkeit, Rangliste am Ende, freie Namen), Download in der Bibliothek, Beispiele per Test geprüft (`core/kiAnleitung.test.ts`). Standards überall geändert: `speedPoints` aus, `showLeaderboard: 'end'`. Nachtrag Ordner: Tabelle `quiz_folders` + `quizzes.folder_id` (Regeln in der Datenbank: eigene Ordner, keine Kreise, höchstens 5 Ebenen, eindeutige Namen; Löschen hebt den Inhalt eine Ebene an); Bibliothek mit Pfad, Ordner-Kacheln (Anzahl Quizze inkl. Unterordner), „Neuer Ordner“, Ordner umbenennen/verschieben/löschen, „Verschieben …“ mit Ordnerbaum, Drag & Drop auf Kacheln und Pfad (`pointerWithin`, am Handy kurz halten); neues Quiz, Import und Duplikat landen im geöffneten Ordner; Suche über alle Ordner mit Ort; Editor und „Spiel einrichten“ führen zurück in den Ordner (`core/folders.ts`, `lib/folders.ts`). Nachtrag Teamrunde (6.6): Einstellungen `teamRound`/`teamRoundTime` (nur Teamspiel, „Spiel einrichten“ und Testmodus; manuelle Neuabstimmung dann aus) und Sicherheitsabfrage `confidence: 'ask'` (Schalter „Sicherheitsabfrage“, nur Runde 1, RPC `set_confidence`). Kein neuer Status: Runde 2 startet automatisch nach Runde 1, die ersten 3 s (`TEAM_TRANSITION_S`) sind der Übergang „Jetzt im Team!“ (Dauer = `teamRoundTime` + 3 s, Schnelligkeit ohne den Übergang), Neuladen löst ihn nicht doppelt aus. Verteilung je Team aus Runde 1 (`core/teamRound.ts`, je Typ `teamHint`: Anzahl an der Option über die Options-ID, gruppierte Werte, blasse Pins, „einig“/„x verschiedene Antworten“) in eigener Tabelle `team_round_hints` mit RLS „nur eigenes Team“ (Migration `20261215000100_team_round.sql`, DB-Tests, `test:rls`). Handy: Runden-Sticker, eigene Antwort aus Runde 1 vorausgewählt mit „Bestätigen“, Hinweis „allein im Team“, Beitritt während Runde 2 erst ab der nächsten Frage (`joined_late`), Auflösung mit „Runde 1 (für dich)“/„Runde 2 (fürs Team)“ und Rückmeldung aus Runde 1. Spieler ohne Team spielen Runde 2 allein (Punkte, keine Teampunkte). Beamer: Zähler je Team in Runde 2 ohne Verteilung, Auflösung Runde 1 und Runde 2 nebeneinander. Wertung: Runde 1 wird erst beim Auflösen geprüft (0 Punkte), Punkte nur aus Runde 2. Zusammenfassung und Diagnose auf Basis von Runde 1 plus „In Runde 2 verbessert“ und „falsch, aber sicher“. Auswertung: je Frage Runde 1 → Runde 2, verbessert/verschlechtert, Wechsel je Team, Matrix richtig/falsch × Sicherheit; CSV mit getrennten Spalten je Runde. Simulation/Testmodus: Simulierte folgen in Runde 2 mit „Einigung im Team“ (`teamAgreement`, Lasttest `--team-agreement`) der Team-Mehrheit, sonst korrigieren sie sich (Testmodus) bzw. antworten zufällig, und prüfen die Verteilung ihres Teams (Test 4 Teams à 6). E2E `tests/e2e/teamrunde.e2e.ts`: 2 Teams à 2 mit Teamrunde und Sicherheitsabfrage von der Lobby bis zum Podium (`e2e.html?quiz=grundversion&teams=2`). Nachtrag „letzter Stand wird gewertet“: Handy speichert angefangene Antworten als Entwurf (`useDraft` je Typ, `player/play/useDraftSaver.ts`, RPC `save_draft`, Tabelle `answer_drafts`, Migration `20261216000100_answer_drafts.sql`), stellt sie nach Neuladen her; Host übernimmt sie beim Schließen einer Runde (`promote_drafts` in `hostFlow.goToPhase`, Zeit = volles Zeitlimit) mit `answers.auto_submitted`; Hinweis am Handy, `*` in der Auswertung, CSV-Spalte „automatisch übernommen“. Nachtrag Ablauf: „Quiz beenden“ am Beamer mit Rückfrage (`hostFlow.endGame`, `gameFlow.endPhase`; laufende Frage zählt nicht), „Beginnen bei Frage …“ in „Spiel einrichten“ und Testmodus (`settings.startIndex`, „Start bei Frage n“), gespielte Fragen über `gameFlow.playedRange` (Zusammenfassung am Handy, Auswertung mit „Nicht gespielt“), Frage „ohne Zeitlimit“ (`timeLimit: null`, Schalter im Editor, Beamer-Sticker statt Countdown). Nachtrag Graphen: Strecken (`segments`, auch senkrecht, gestrichelt), Vielecke (`polygons`, 3–20 Ecken, Fläche färbbar) und `axes: false` (nur Kästchengitter) – im Editor als Listen „Strecke“/„Vieleck“ mit Koordinaten und Schalter „Achsen zeigen“, KI-Anleitung mit Geometrie-Beispiel; Graphen haben immer den gleichen Maßstab in x und y (Seitenverhältnis genau wie der Ausschnitt, gemeinsamer Gitterabstand, quadratische Kästchen), Hinweis im Editor bei sehr flachen/hohen Ausschnitten. Rückmeldung zur gewählten Antwort am Handy (z. B. Zeile bei „Fehler finden“) im pastellgelben Kasten wie die Erklärung; richtig/falsch zeigt das Ergebnis darüber. Schaufenster-Quiz `quizzes/examples/mathe-rundgang.json` (alle 11 Typen mit gemischten Themen: Pythagoras, Vierecke im Kästchengitter, Brüche, Zahlbereiche, Gleichungen, Geraden, Parabeln; auf der Testseite als `e2e.html?quiz=rundgang`). Sicherheitsabfrage am Handy auch nach Ablauf der Zeit bis zur Auflösung (Status `closed`, nur Runde 1). Startseite leitet zurück ins laufende Spiel (gemerkt im Browser, solange die Spielansicht in den letzten 2 Stunden offen war; nicht bei beendetem Spiel oder nach Entfernen), z. B. nach Tippen aufs Logo. Gitterabstand am Handy und Beamer gleich (mit Achsen bis 10 Kästchen, ohne Achsen ganze Einheiten bis 20 Kästchen). Namen von Strecken und Vielecken größer und fett mit hellem Rand; Strecken-Namen mit Abstand neben der Mitte, auf der vom nächsten Vieleck abgewandten Seite (`labelNormal`), Vieleck-Namen im Schwerpunkt. Teamrunde: Sicherheitsabfrage zu Runde 1 auch auf dem Übergangsbildschirm „Jetzt im Team!“. Lange Kategorie-Namen bei „Kategorien“ werden umgebrochen (mit Silbentrennung) statt über die Box hinauszuragen. Editor: Button „Exportieren“ lädt das Quiz als JSON-Datei (`.quizel.json`, Format 8) herunter, wie „Exportieren“ in der Bibliothek. KI-Anleitung: längere Formeln/Funktionsterme in Aufgabentext und Erklärung abgesetzt mit `$$…$$` (zentriert). Nachtrag Kurslisten: Tabelle `course_lists` (Migration `20261217000100_course_lists.sql`, RLS nur Besitzerin, DB-Tests) – Seite „Kurs- und Team-Listen“ (`#/host/teams`, umschaltbar Kurslisten/Team-Listen; Namen einer Kursliste zeilenweise, Hinweis Kürzel bzw. Vorname + Initiale), im Einzelspiel „Spitznamen: aus Kursliste“ mit Auswahl der Kursliste (statt bisher Kürzel aus einer Team-Liste); Beitritt mit Namens-Raster und Rückfrage „Bist du wirklich …?“ („Ja, ich bin …“ / „Nein, zurück“, auch bei Team-Listen); im Spieler-Dialog „Namen ändern“ mit Auswahl aus der Kursliste, vergebene Namen werden getauscht (RPC `assign_roster_name`, Hinweis „… und … tauschen die Namen“). Nachtrag Registrieren: Button „Registrieren“ auf der Anmeldeseite (und „Für Lehrkräfte: Anmelden · Registrieren“ auf der Startseite) → `#/login/registrieren` mit E-Mail, Passwort (zweimal, mind. 8 Zeichen) und Einladungscode; Code wird vorab geprüft, danach Bestätigungs-Mail. Tabelle `private.invite_codes` (Migration `20261218000100_invite_codes.sql`, nur per SQL; Groß-/Kleinschreibung egal, optional `max_uses`/`expires_at`/`active`), Trigger auf `auth.users` verbraucht den Code, entfernt ihn aus den Metadaten und trägt das Konto in `private.teachers` ein (anonyme Anmeldungen nie; Fehler verhindern keine Registrierung); DB-Tests. Für fremde Adressen braucht Supabase einen eigenen SMTP-Server (README). Nachtrag Konto: `#/host/konto` („Konto“ in der Kopfzeile) – E-Mail-Adresse ändern (`auth.updateUser`, Bestätigungslinks an alte und neue Adresse, offener Wechsel wird angezeigt); Rückleitung der Links (`type=email_change` bzw. `#message=…` nach dem ersten von zwei Links) führt zur Konto-Seite mit Hinweis. Passwort ändern auf derselben Seite (bisheriges Passwort wird per erneuter Anmeldung geprüft, neues mind. 8 Zeichen, zweimal). Nachtrag Domain: Quizel zieht nach `https://quizel.pausenbrot.net/` (Basis `/`, für GitHub Pages `QUIZEL_BASE=/quizel/`), Plattform-Startseite `site/` für `https://pausenbrot.net/` im selben Design (Werkzeug-Kacheln, Impressum, Datenschutz; `npm run build:site`). Deploy-Workflow lädt beides per FTPS (lftp) zu All-Inkl, Startseite nur ohne Platzhalter „BITTE AUSFÜLLEN“; GitHub Pages bleibt bis `vars.QUIZEL_URL` gesetzt ist, danach Weiterleitung inkl. `#/join/…`. `.htaccess` mit Cache-Regeln (HTML nie, Assets ein Jahr). Impressum/Datenschutz-Links auf Start- und Anmeldeseite. Kurzanleitung für Lehrkräfte `site/quizel-anleitung.html` (pausenbrot.net/quizel-anleitung.html), verlinkt auf der Quizel-Kachel; deutsche Supabase-Mailvorlagen in `supabase/email-templates/`. Nachtrag Gleichstand: gleiche Punkte = gleicher Platz ohne Lücke (1, 1, 2 …, `scoring.ranksOf`); auf dem Podium stehen Gleichplatzierte gemeinsam auf einer Stufe (bis 4 Namen, sonst „+ n weitere“, „je … Punkte“), am Ende stehen alle mit Platz 1–3 in der Rangliste. Kein Dunkelmodus: `color-scheme: only light` (CSS und `<meta>` in allen Seiten und Mailvorlagen), damit die Farben auf allen Geräten gleich sind. Startseite pausenbrot.net mit eigenem Logo (Toast, `site/public/pausenbrot-logo.webp`, auch klein im Schriftzug, Favicon und Touch-Icon als PNG), ohne die drei Grundsätze-Pillen. Nachtrag Navigation: Kopfzeile der Lehrkraft mit Hauptbereichen Bibliothek · Hausaufgaben · Auswertungen (früher „Vergangene Spiele“) · Kurslisten, aktiver Bereich markiert (am Handy 2 × 2), Konto-Menü mit E-Mail, „Konto“ und „Abmelden“; Aufklappmenü `ui/Menu` (Tastatur: Pfeile, Escape, Klick daneben). Bibliothek: Titelzeile nur „+ Neues Quiz“ und „Mehr ▾“ (Neuer Ordner, Quiz importieren … als Dialog, KI-Anleitung; im Ordner zusätzlich umbenennen/verschieben/löschen), Quiz-Karte mit „Spiel starten“, „Als Hausaufgabe“, „Bearbeiten“ und Menü „⋯“ (Verschieben, Duplizieren, Exportieren, Löschen), Umschalter Kacheln/Liste (im Browser gemerkt). Kopfzeile als schwebende Karte (Rand, Ecken, Schatten statt durchgehender Linie), gelbe Markierung gleitet zum gewählten Bereich. „Spiel einrichten“ (auch Testmodus) in drei Kästen „Wer spielt?“ (Modus, Zuteilung bzw. Namen mit Kurs-/Team-Liste direkt darunter, Anonymität), „Punkte“ (Rangliste, Schnelligkeit, Teampunkte nur bei Punkten), „Ablauf“ (Zeit, Startfrage, Teamrunde); „Weitere Einstellungen“ eingeklappt mit Zähler „n geändert“; Zusammenfassung mit „Spiel erstellen“ rechts mitlaufend bzw. am Handy unten (`host/setup/setupSummary.ts`). „+ Neues Quiz“ öffnet ein Auswahlfenster: „Leer beginnen“, „Datei importieren“ (Datei ablegen/auswählen oder Text einfügen, danach Editor) und „Mit KI erstellen“ (3 Schritte mit Download der KI-Anleitung und Ablagefläche) (`host/library/NewQuizDialog.tsx`, `useQuizImport.ts`); Quizel-Datei auf die Bibliothek ziehen importiert in den geöffneten Ordner; „Mehr“ enthält nur noch Ordner-Aktionen. Erfolgsmeldungen (z. B. „… wurde gelöscht“) verschwinden nach 5 s von selbst (`ui/useNotice`). Editor aufgeräumt: Kopfzeile „Gespeichert · bereit ✓“ als Text, „Exportieren“ im Menü „⋯“, nur „Testen“ und „Spiel starten“ als Buttons; Vorschau-Schalter als kompakte Leisten (`Segmented compact`), Hinweis „mit 24 Beispiel-Antworten“ nur bei Verteilung/Auflösung, Beamer-Vorschau ohne Bedien-Buttons. |
| 8 Bushaltestelle (später) | zurückgestellt | |
| Lernkrümel (Hausaufgaben) | fertig (2026-12-21) | eigenes Werkzeug unter `lernkruemel.pausenbrot.net` (SuS) bzw. im Quizel-Lehrkräftebereich, Etappen K1–K3 und Status in `KRUEMEL.md` |
