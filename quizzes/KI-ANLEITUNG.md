# Anleitung für die KI: Quiz-Datei für Quizel erstellen

> **Für die Lehrkraft:** Gib diese Datei zusammen mit einem kurzen Auftrag an eine KI, z. B.:
> „Erstelle ein Quiz für die **EF** in **Mathematik** zum Thema **Ganzrationale Funktionen: Symmetrie und Grenzverhalten**, **12 Fragen**.“
> Die KI antwortet mit einer JSON-Datei. Speichere sie als `.json` (oder kopiere den Text) und importiere sie in der Quiz-Bibliothek. Feinschliff, Bilder und Änderungen machst du danach im Editor.

---

## 0. Deine Aufgabe (an die KI)

Du erstellst **ein** Quiz für **Quizel**, ein Live-Quiz für den Schulunterricht. Die Lehrkraft startet es am Beamer, die Schülerinnen und Schüler (SuS) antworten am Smartphone. Die Lehrkraft nennt dir nur:

- **Thema bzw. Fragengebiet** (Pflicht)
- ggf. **Klasse/Stufe** und **Fach**
- ggf. **Anzahl der Fragen**
- ggf. Wünsche (z. B. „ohne Graphen“, „mit Infofolie am Anfang“)

Alles andere entscheidest du selbst nach dieser Anleitung: passende Aufgabentypen, Fragen, Lösungen, typische Fehler mit Rückmeldung, Erklärungen, Zeiten und Themen-Schlagwörter.

**Ausgabe:**

1. Gib die komplette Quiz-Datei in **genau einem** Codeblock mit der Sprache `json` aus.
2. Darunter höchstens 3 kurze Zeilen auf Deutsch: was das Quiz abdeckt und welche Annahmen du getroffen hast (z. B. „Klasse nicht genannt, EF angenommen“).
3. Keine Rückfragen. Fehlt eine Angabe, triff eine sinnvolle Annahme und nenne sie.

Die Datei wird beim Import streng geprüft. **Halte dich exakt an die Felder, Grenzen und Regeln unten** – unbekannte Aufgabentypen, fehlende Pflichtfelder oder überschrittene Grenzen führen dazu, dass der Import abgelehnt wird.

---

## 1. Aufbau der Datei

```json
{
  "format": "quizel",
  "version": 1,
  "title": "Ganzrationale Funktionen – Symmetrie und Grenzverhalten",
  "description": "Wiederholung vor der Klausur",
  "tags": ["EF", "Mathematik", "Ganzrationale Funktionen"],
  "settings": {
    "scoring": true,
    "speedPoints": false,
    "showLeaderboard": "end",
    "nicknameMode": "free",
    "defaultTimeLimit": 30
  },
  "questions": [
    {
      "id": "q1",
      "type": "truefalse",
      "prompt": "Gegeben ist $$f(x)=x^4-3x^2$$ Der Graph von $f$ ist achsensymmetrisch zur $y$-Achse.",
      "tags": ["Symmetrie"],
      "correct": true,
      "explanation": "Nur gerade Exponenten – also gilt $f(-x)=f(x)$."
    }
  ]
}
```

| Feld          | Pflicht | Regeln                                                  |
| ------------- | ------- | ------------------------------------------------------- |
| `format`      | ja      | immer `"quizel"`                                        |
| `version`     | ja      | immer `1`                                               |
| `title`       | ja      | 1–200 Zeichen, knapp und aussagekräftig, ohne Klasse    |
| `description` | nein    | höchstens 2000 Zeichen, ein Satz genügt                 |
| `tags`        | ja      | Schlagwörter des Quiz, siehe unten                      |
| `settings`    | ja      | **genau** wie im Beispiel oben übernehmen (siehe unten) |
| `questions`   | ja      | 1–200 Fragen (siehe Abschnitt 3 und 4)                  |

### Schlagwörter des Quiz (`tags`)

Immer in dieser Reihenfolge, jeweils nur, wenn aus dem Auftrag erkennbar:

1. **Klasse/Stufe**, z. B. `"Klasse 7"`, `"Klasse 10"`, `"EF"`, `"Q1"`, `"Q2"`
2. **Fach**, z. B. `"Mathematik"`, `"Physik"`
3. **Thema**, z. B. `"Ganzrationale Funktionen"`, `"Bruchrechnung"`

Jedes Schlagwort höchstens 60 Zeichen. Nichts erfinden: Ist die Klasse nicht erkennbar, lass sie weg. Ist das Fach nicht genannt, aber eindeutig (z. B. „Nullstellen quadratischer Funktionen“), setze es.

### Einstellungen (`settings`)

Übernimm diesen Block **unverändert**:

```json
{
  "scoring": true,
  "speedPoints": false,
  "showLeaderboard": "end",
  "nicknameMode": "free",
  "defaultTimeLimit": 30
}
```

Bedeutung: Einzelspiel mit Punkten, Schnelligkeit zählt **nicht**, Rangliste **nur am Ende**, SuS wählen ihren Namen frei. Nur wenn die Lehrkraft ausdrücklich etwas anderes wünscht, darfst du abweichen – erlaubt sind dann ausschließlich diese Felder:

| Feld                   | Werte                                                                     |
| ---------------------- | ------------------------------------------------------------------------- |
| `scoring`              | `true` / `false` (ohne Punkte, z. B. für reine Diagnose)                  |
| `speedPoints`          | `true` / `false`                                                          |
| `showLeaderboard`      | `"every"` (nach jeder Frage), `"end"`, `"never"`                          |
| `nicknameMode`         | `"free"`, `"generated"` (Zufallsnamen)                                    |
| `anonymity`            | `"off"`, `"beamer"` (keine Namen am Beamer), `"full"` (komplett anonym)   |
| `defaultTimeLimit`     | ganze Zahl 5–600 (Sekunden)                                               |
| `showQuestionOnDevice` | `true` / `false`                                                          |
| `shuffleOptions`       | `true` / `false`                                                          |
| `allowLateJoin`        | `true` / `false`                                                          |
| `confidence`           | `"off"`, `"ask"` (SuS geben nach der Antwort an: sicher/unsicher/geraten) |
| `teamRound`            | `true` / `false` (Teamrunde: erst allein, dann im Team; nur im Teamspiel) |
| `teamRoundTime`        | ganze Zahl 10–600 (Sekunden für die Teamrunde, Standard 45)               |

---

## 2. Texte, Formeln und JSON-Regeln

- Alle Texte auf **Deutsch**. SuS werden **geduzt** („Bestimme …“, „Ordne …“).
- Texte sind **Markdown-light**: `**fett**`, `*kursiv*`, Zeilenumbruch mit `\n`. **Kein HTML**, keine Listen, keine Überschriften, keine Links, keine Bilder.
- Formeln in **KaTeX**: inline `$…$`, abgesetzt `$$…$$`. Ein echtes Dollarzeichen schreibst du als `\\$`.
- **Längere Formeln und Funktionsterme stehen abgesetzt** mit `$$…$$` – sie erscheinen dann in einer eigenen Zeile, zentriert und gut lesbar (auch am Beamer). Das gilt vor allem im Aufgabentext (`prompt`) und in der Erklärung (`explanation`):
  - richtig: `"Berechne alle Nullstellen von $$f(x)=x^3-4x$$"`
  - richtig: `"Gegeben ist $$f(x)=-2x^5+x^2$$ Wie verhält sich $f(x)$ für $x \\to +\\infty$?"`
  - Kurze Ausdrücke im Satz bleiben inline: `$a$`, `$x=2$`, `$P(2 \\mid 4)$`, `$f'(x)$`, `$y$-Achse`.
  - In Antwortoptionen, Zeilen von „Fehler finden“, Elementen und Kategorien bleibt alles inline mit `$…$` (die Kachel ist klein).
- **Wichtig – JSON-Escaping:** Jeder Backslash muss im JSON **verdoppelt** werden.
  - richtig: `"$\\frac{1}{2}$"`, `"$x \\to \\infty$"`, `"$P(2 \\mid 4)$"`, `"$\\sqrt{2}$"`
  - falsch: `"$\frac{1}{2}$"` (zerstört die Datei oder die Formel)
- Punkte schreibst du in Formeln als `$P(2 \\mid 4)$`, Dezimalzahlen mit Komma: `$0{,}5$`.
- Gültiges JSON: doppelte Anführungszeichen, keine Kommentare, kein Komma nach dem letzten Element.

---

## 3. Gemeinsame Felder jeder Frage

| Feld          | Pflicht         | Regeln                                                                                                                                                                                              |
| ------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`          | ja              | eindeutig im Quiz, 1–64 Zeichen: `"q1"`, `"q2"`, …                                                                                                                                                  |
| `type`        | ja              | einer der 11 Typen aus Abschnitt 4                                                                                                                                                                  |
| `prompt`      | ja              | Aufgabentext, höchstens 2000 Zeichen (KaTeX erlaubt). Kurz und klar – er wird am Beamer und am Handy gezeigt.                                                                                       |
| `tags`        | ja (Empfehlung) | **Unterthemen** für die Diagnose, 1–2 je Frage, je höchstens 60 Zeichen, z. B. `["Symmetrie"]`. Nicht Klasse/Fach wiederholen. Pro Quiz 2–5 verschiedene Unterthemen, **immer gleich geschrieben**. |
| `explanation` | ja (Empfehlung) | Kurze Erklärung der Lösung (1–2 Sätze, KaTeX erlaubt), wird bei der Auflösung gezeigt. Höchstens 2000 Zeichen.                                                                                      |
| `timeLimit`   | nein            | Sekunden (ganze Zahl 5–600). Weglassen = 30 s. `null` = ohne Zeitlimit (nur wenn ausdrücklich gewünscht). Richtwerte siehe Abschnitt 5.                                                             |
| `points`      | nein            | Grundpunkte (ganze Zahl 0–10000). Weglassen = 1000. Nur für besonders aufwendige Aufgaben `2000`.                                                                                                   |
| `media`       | nein            | ein Funktionsgraph zur Aufgabe (Abschnitt 6). **Keine Bilder** – die fügt die Lehrkraft später im Editor ein.                                                                                       |

---

## 4. Die Aufgabentypen

Wähle für jede Frage den Typ, der das Wissen am besten prüft. Überblick:

| Typ          | Wofür                                                                      | Bewertet |
| ------------ | -------------------------------------------------------------------------- | -------- |
| `mc`         | Auswahl aus 2–6 Antworten; falsche Antworten bilden **typische Fehler** ab | ja       |
| `truefalse`  | Aussage beurteilen                                                         | ja       |
| `number`     | echtes Rechnen: Zahl(en), Brüche, Punkte eingeben                          | ja       |
| `order`      | Schritte eines Verfahrens ordnen                                           | ja       |
| `match`      | Paare zuordnen, z. B. Term ↔ Graph, Term ↔ Eigenschaft                     | ja       |
| `categorize` | Elemente in 2–4 Kategorien sortieren                                       | ja       |
| `pin`        | Punkte in einem Graphen anklicken (Nullstellen, Extrempunkte …)            | ja       |
| `slider`     | Wert mit Schieberegler einstellen, optional mit Live-Graph                 | ja       |
| `finderror`  | Erste fehlerhafte Zeile einer Rechnung finden                              | ja       |
| `poll`       | Umfrage/Selbsteinschätzung, keine richtige Antwort                         | nein     |
| `slide`      | Infofolie (Merksatz, Zwischenüberschrift), keine Antwort                   | nein     |

### 4.1 `mc` – Multiple Choice

```json
{
  "id": "q2",
  "type": "mc",
  "prompt": "Gegeben ist $$f(x)=-2x^5+x^2$$ Wie verhält sich $f(x)$ für $x \\to +\\infty$?",
  "tags": ["Grenzverhalten"],
  "multi": false,
  "options": [
    {
      "id": "a",
      "text": "$f(x) \\to +\\infty$",
      "correct": false,
      "feedback": "Achte auf das Vorzeichen des Leitkoeffizienten."
    },
    {
      "id": "b",
      "text": "$f(x) \\to 0$",
      "correct": false,
      "feedback": "Ganzrationale Funktionen vom Grad ≥ 1 streben nie gegen 0."
    },
    { "id": "c", "text": "$f(x) \\to -\\infty$", "correct": true }
  ],
  "explanation": "Entscheidend ist der Summand mit dem höchsten Exponenten: $-2x^5$."
}
```

- `options`: **2–6** Antworten mit eindeutigen `id` (`"a"`, `"b"`, …), `text` 1–500 Zeichen, `correct` true/false.
- `multi: false` (Einzelwahl): **genau eine** richtige Antwort. `multi: true`: mindestens eine richtige; dann zusätzlich `"partial": true`, wenn Teilpunkte vergeben werden sollen.
- **`feedback` bei jeder falschen Antwort** (höchstens 500 Zeichen): benennt den typischen Fehler, der zu dieser Antwort führt, ohne die Lösung zu verraten. Das ist das Herzstück der Diagnose.
- Falsche Antworten sind **plausible Fehlvorstellungen**, keine offensichtlich absurden Optionen.
- Die richtige Antwort steht **nicht immer an derselben Stelle** – verteile sie über das Quiz.

### 4.2 `truefalse` – Richtig oder falsch

```json
{
  "id": "q3",
  "type": "truefalse",
  "prompt": "Jede Funktion 3. Grades hat genau drei Nullstellen.",
  "tags": ["Nullstellen"],
  "correct": false,
  "feedbackWrong": "Gegenbeispiel: $f(x)=x^3+x$ hat nur eine Nullstelle.",
  "explanation": "Eine Funktion 3. Grades hat **höchstens** drei Nullstellen."
}
```

- `prompt` ist die zu beurteilende **Aussage**.
- `correct`: ist die Aussage wahr?
- `feedbackWrong` (optional, höchstens 500 Zeichen): Rückmeldung für alle, die falsch liegen.
- Mische wahre und falsche Aussagen.

### 4.3 `number` – Zahleneingabe

```json
{
  "id": "q4",
  "type": "number",
  "prompt": "Berechne alle Nullstellen von $$f(x)=x^3-4x$$",
  "tags": ["Nullstellen"],
  "fields": [
    { "label": "x₁", "kind": "number" },
    { "label": "x₂", "kind": "number" },
    { "label": "x₃", "kind": "number" }
  ],
  "solution": [-2, 0, 2],
  "unordered": true,
  "timeLimit": 90,
  "explanation": "$x^3-4x=x(x^2-4)=0$, also $x=0$ oder $x=\\pm 2$."
}
```

- `fields`: **1–6** Eingabefelder, `label` 1–30 Zeichen (Unicode-Indizes wie `x₁` sind gut), `kind` `"number"` oder `"point"`.
- `solution`: **eine Lösung je Feld**, gleiche Reihenfolge. Zahl für `"number"`, `[x, y]` für `"point"` – als JSON-Zahlen (`0.5`, `-2`, `0.3333333333`), nicht als Text.
- `unordered: true`, wenn die Reihenfolge egal ist (Nullstellen, Schnittpunkte). Dann die Lösungen trotzdem aufsteigend angeben.
- `tolerance`: absolute Toleranz, Standard `0.01`. Bei gerundeten Ergebnissen im `prompt` sagen, wie gerundet wird („auf zwei Nachkommastellen“), und `tolerance` passend setzen (z. B. `0.01`).
- **„Keine Lösung“** (z. B. negative Diskriminante): `"allowNone": true` und `"solution": []`. Soll es einen Knopf „keine Lösung“ geben, obwohl es Lösungen gibt (als Falle), setze `"allowNone": true` mit normaler `solution`.
- SuS können Brüche (`3/4`), Komma oder Punkt eingeben; Punkte als `(2|0)`.
- Die Anzahl der Felder verrät die Anzahl der Lösungen – das ist gewollt. Wenn die Anzahl selbst gefragt ist, nimm `mc`.

Beispiel mit Punkt:

```json
{
  "id": "q5",
  "type": "number",
  "prompt": "Bestimme den Scheitelpunkt von $$f(x)=(x-3)^2+1$$",
  "tags": ["Scheitelpunktform"],
  "fields": [{ "label": "S", "kind": "point" }],
  "solution": [[3, 1]],
  "explanation": "Aus $f(x)=(x-d)^2+e$ liest man $S(d \\mid e)$ ab."
}
```

### 4.4 `order` – Reihenfolge

```json
{
  "id": "q6",
  "type": "order",
  "prompt": "Bringe die Schritte zur Berechnung der Nullstellen in die richtige Reihenfolge: $$f(x)=x^3-4x$$",
  "tags": ["Nullstellen"],
  "items": [
    { "id": "a", "text": "Ansatz $f(x)=0$ aufschreiben" },
    { "id": "b", "text": "$x$ ausklammern" },
    { "id": "c", "text": "Satz vom Nullprodukt anwenden" },
    { "id": "d", "text": "Nullstellen angeben" }
  ],
  "partial": true,
  "timeLimit": 60
}
```

- `items`: **2–8** Elemente in der **richtigen** Reihenfolge, eindeutige `id`, `text` 1–300 Zeichen. Die App mischt sie selbst.
- `partial: true`: Teilpunkte für jedes Element an der richtigen Position (empfohlen ab 4 Elementen).
- Die Reihenfolge muss **eindeutig** sein.

### 4.5 `match` – Zuordnen

```json
{
  "id": "q7",
  "type": "match",
  "prompt": "Ordne jedem Term sein Verhalten für $x \\to +\\infty$ zu.",
  "tags": ["Grenzverhalten"],
  "pairs": [
    { "left": { "text": "$2x^3-x$" }, "right": { "text": "gegen $+\\infty$" } },
    { "left": { "text": "$-x^4+5x^2$" }, "right": { "text": "gegen $-\\infty$" } },
    { "left": { "text": "$\\frac{1}{x^2}$" }, "right": { "text": "gegen $0$" } }
  ],
  "partial": true,
  "timeLimit": 60
}
```

- `pairs`: **2–6** Paare. Jede Seite ist ein Inhalt mit `text` (1–500 Zeichen) und/oder `graph` (Abschnitt 6).
- Die rechte Seite wird automatisch gemischt. Alle rechten Inhalte müssen **verschieden** sein, jede Zuordnung eindeutig.
- `partial: true` für Teilpunkte je richtigem Paar (empfohlen).
- Term ↔ Graph: Graph als `{ "graph": { … } }` auf einer Seite. **Im Graphen kein `label` mit dem Term** – sonst ist die Lösung verraten.

```json
{
  "id": "q8",
  "type": "match",
  "prompt": "Ordne jedem Term den passenden Graphen zu.",
  "tags": ["Darstellungswechsel"],
  "pairs": [
    {
      "left": { "text": "$f(x)=x^2-1$" },
      "right": {
        "graph": {
          "kind": "graph",
          "viewport": [-3, 3, -3, 3],
          "functions": [{ "term": "x^2 - 1" }]
        }
      }
    },
    {
      "left": { "text": "$g(x)=-x^2+1$" },
      "right": {
        "graph": {
          "kind": "graph",
          "viewport": [-3, 3, -3, 3],
          "functions": [{ "term": "-x^2 + 1" }]
        }
      }
    },
    {
      "left": { "text": "$h(x)=x^3$" },
      "right": {
        "graph": { "kind": "graph", "viewport": [-3, 3, -3, 3], "functions": [{ "term": "x^3" }] }
      }
    }
  ],
  "partial": true,
  "timeLimit": 75
}
```

### 4.6 `categorize` – Kategorien

```json
{
  "id": "q9",
  "type": "categorize",
  "prompt": "Sortiere die Funktionen nach ihrer Symmetrie.",
  "tags": ["Symmetrie"],
  "categories": [
    { "id": "achse", "label": "achsensymmetrisch" },
    { "id": "punkt", "label": "punktsymmetrisch" },
    { "id": "keine", "label": "keine einfache Symmetrie" }
  ],
  "items": [
    { "id": "i1", "content": { "text": "$x^4-3x^2$" }, "category": "achse" },
    { "id": "i2", "content": { "text": "$x^3+x$" }, "category": "punkt" },
    { "id": "i3", "content": { "text": "$x^2+x$" }, "category": "keine" },
    { "id": "i4", "content": { "text": "$-2x^5$" }, "category": "punkt" },
    { "id": "i5", "content": { "text": "$5$" }, "category": "achse" }
  ],
  "timeLimit": 60
}
```

- `categories`: **2–4** Kategorien, eindeutige `id` (1–32 Zeichen), `label` 1–80 Zeichen.
- `items`: **3–8** Elemente, eindeutige `id`, `content` mit `text` und/oder `graph`, `category` = `id` einer Kategorie.
- Jede Kategorie sollte mindestens ein Element haben. Teilpunkte gibt es automatisch.

### 4.7 `pin` – Punkte im Graphen anpinnen

```json
{
  "id": "q10",
  "type": "pin",
  "prompt": "Setze alle Extrempunkte von $$f(x)=x^4-2x^2$$",
  "tags": ["Extrempunkte"],
  "board": {
    "kind": "graph",
    "viewport": [-3, 3, -2, 4],
    "functions": [{ "term": "x^4 - 2*x^2" }]
  },
  "targets": [
    { "x": -1, "y": -1, "dx": 0.25, "dy": 0.3 },
    { "x": 0, "y": 0, "dx": 0.25, "dy": 0.3 },
    { "x": 1, "y": -1, "dx": 0.25, "dy": 0.3 }
  ],
  "maxPins": 4,
  "timeLimit": 45
}
```

- `board`: ein Funktionsgraph (Abschnitt 6). Keine Bilder.
- `targets`: **1–10** Zielpunkte in Koordinaten des Graphen, alle **innerhalb** des `viewport`. `dx`, `dy` (> 0) sind die Toleranz in Koordinateneinheiten (Ellipse). Richtwert: `dx` ≈ 4 % der x-Breite, `dy` ≈ 5 % der y-Höhe des Ausschnitts.
- `maxPins`: ganze Zahl 1–10, **mindestens so groß wie die Zahl der Ziele**. Empfehlung: Ziele + 1, damit die Anzahl nicht verraten wird. Überzählige falsche Pins kosten Punkte.
- `showPinCount: true` zeigt „Setze n Punkte“ – nur, wenn die Anzahl nicht Teil der Aufgabe ist.
- Ziele müssen gut sichtbar und ausreichend weit voneinander entfernt sein.

### 4.8 `slider` – Schieberegler

```json
{
  "id": "q11",
  "type": "slider",
  "prompt": "Stelle $a$ so ein, dass der Graph von $f(x)=a \\cdot x^3$ durch $P(2 \\mid 4)$ verläuft.",
  "tags": ["Parameter"],
  "min": -2,
  "max": 2,
  "step": 0.1,
  "solution": 0.5,
  "tolerance": 0.05,
  "partial": true,
  "liveGraph": {
    "kind": "graph",
    "viewport": [-3, 3, -6, 6],
    "parameter": "a",
    "functions": [{ "term": "a*x^3" }],
    "points": [{ "x": 2, "y": 4, "label": "P" }]
  },
  "timeLimit": 45
}
```

- `min` < `max`, `step` > 0 (höchstens 10000 Stufen), `solution` zwischen `min` und `max` und **mit `step` erreichbar** (`min + k·step`).
- `tolerance` ≥ 0, mindestens `step / 2`. `partial: true`: Teilpunkte bis zur doppelten Toleranz.
- `liveGraph` (optional): Graph wie in Abschnitt 6 plus `parameter` (ein Buchstabe außer `x` und `e`), der im Term vorkommt. Zielpunkte über `points`.
- Ohne `liveGraph` eignet sich der Regler auch zum Schätzen („Wie groß ist …?“).

### 4.9 `finderror` – Fehler finden

```json
{
  "id": "q12",
  "type": "finderror",
  "prompt": "Bestimme die Nullstellen von $$f(x)=x^3-4x$$ In welcher Zeile steckt der **erste** Fehler?",
  "tags": ["Nullstellen"],
  "lines": [
    { "text": "$x^3-4x=0$", "feedback": "Der Ansatz ist richtig." },
    {
      "text": "$x^2-4=0$",
      "feedback": "Hier wurde durch $x$ geteilt – dabei geht $x=0$ verloren."
    },
    { "text": "$x^2=4$", "feedback": "Diese Umformung ist richtig – der Fehler liegt davor." },
    { "text": "$x_1=-2,\\; x_2=2$", "feedback": "Folgefehler: $x=0$ fehlt." }
  ],
  "errorLine": 1,
  "timeLimit": 60,
  "explanation": "Ausklammern statt Teilen: $x(x^2-4)=0$ liefert auch $x=0$."
}
```

- `lines`: **2–12** Zeilen, `text` 1–300 Zeichen (meist eine Formel), `feedback` optional (höchstens 500 Zeichen) – wird gezeigt, wenn diese Zeile getippt wurde. Gib **jeder** Zeile ein `feedback`.
- `errorLine`: **Index ab 0** der **ersten** fehlerhaften Zeile (erste Zeile = 0). Alle Zeilen davor sind korrekt.
- Der Fehler soll ein **typischer** Schülerfehler sein.

### 4.10 `poll` – Umfrage

```json
{
  "id": "q13",
  "type": "poll",
  "prompt": "Wie sicher fühlst du dich beim Bestimmen von Symmetrie?",
  "options": [
    { "id": "a", "text": "sehr sicher" },
    { "id": "b", "text": "eher sicher" },
    { "id": "c", "text": "eher unsicher" },
    { "id": "d", "text": "sehr unsicher" }
  ]
}
```

- `options`: **2–6**, eindeutige `id`, `text` 1–500 Zeichen. `multi: true` erlaubt Mehrfachwahl. Kein `correct`, keine Punkte.
- Nur einsetzen, wenn gewünscht oder als Selbsteinschätzung am Anfang/Ende sinnvoll.

### 4.11 `slide` – Infofolie

```json
{
  "id": "q14",
  "type": "slide",
  "title": "Merke: Symmetrie",
  "prompt": "Nur gerade Exponenten: **achsensymmetrisch** zur $y$-Achse.\nNur ungerade Exponenten: **punktsymmetrisch** zum Ursprung."
}
```

- `title` optional (höchstens 120 Zeichen), Inhalt steht im `prompt`, optional `media` mit Graph.
- Keine Antwort, kein `timeLimit` nötig. Sparsam verwenden (z. B. Merksatz vor einem neuen Abschnitt).

---

## 5. Ein gutes Quiz zusammenstellen

**Anzahl:** wie gewünscht; ohne Angabe **10 Fragen**. Infofolien und Umfragen zählen nicht mit, wenn die Lehrkraft eine Anzahl Fragen nennt.

**Mischung:**

- Mindestens **3 verschiedene** bewertete Typen; kein Typ mehr als etwa 40 % der Fragen.
- `mc` und `truefalse` für Begriffe und Fehlvorstellungen, `number` für echtes Rechnen, `match`/`categorize` für Darstellungswechsel und Klassifizieren, `pin`/`slider` bei Graphen, `order` für Verfahren, `finderror` für Fehleranalyse.
- Aufsteigende Schwierigkeit: leichter Einstieg, schwierigere Aufgaben in der Mitte und am Ende.
- `poll` und `slide` nur, wenn gewünscht oder klar sinnvoll – höchstens je eine.

**Zeit (`timeLimit`, Sekunden) – Richtwerte:**

| Typ                                    | Zeit                         |
| -------------------------------------- | ---------------------------- |
| `truefalse`                            | 20                           |
| `mc`                                   | 30 (mit Rechnung 45–60)      |
| `poll`                                 | 20                           |
| `number`                               | 60–120 je nach Rechenaufwand |
| `order`, `categorize`, `pin`, `slider` | 45–75                        |
| `match`                                | 60–90                        |
| `finderror`                            | 60–90                        |

Lass `timeLimit` weg, wenn 30 s passen.

**Fachliche Qualität:**

- Jede Aufgabe ist **eindeutig lösbar**; prüfe jede Lösung selbst nach (rechne sie aus).
- Passend zur Klassenstufe und zum Lehrplan; Bezeichnungen wie im deutschen Unterricht üblich.
- Aufgabentexte so kurz wie möglich, aber vollständig. Keine Hinweise auf die Lösung im Text.
- Falsche Antworten und Fehlerzeilen bilden **typische Fehler** ab und tragen eine hilfreiche Rückmeldung.
- Jede bewertete Frage hat eine `explanation`.
- Am Handy ist wenig Platz: Antworttexte kurz halten (möglichst unter 80 Zeichen).

---

## 6. Graphen (Funktionen und Geometrie)

Ein Graph kann als `media` (Graph zur Aufgabe), als `board` (bei `pin`), als Inhalt in `match`/`categorize` (`"graph"`) oder als `liveGraph` (bei `slider`) vorkommen.

```json
{
  "kind": "graph",
  "viewport": [-4, 4, -3, 5],
  "grid": true,
  "functions": [
    { "term": "0.5*x^2 - 1", "color": "blue", "label": "f" },
    { "term": "sqrt(x)", "color": "red", "domain": [0, 4] }
  ],
  "points": [{ "x": 2, "y": 1, "label": "P" }]
}
```

- `viewport`: `[xmin, xmax, ymin, ymax]` mit `xmin < xmax` und `ymin < ymax`. So wählen, dass alle wichtigen Stellen gut sichtbar sind; möglichst ähnliche Breite und Höhe.
- `functions`: höchstens 6, `term` in **Rechen-Syntax** (nicht LaTeX!), höchstens 200 Zeichen:
  - Variable `x` (beim `slider`-`liveGraph` zusätzlich der Parameter)
  - Rechenzeichen `+ - * / ^` und Klammern; **Mal immer ausschreiben**: `2*x^3`, nicht `2x^3`
  - Funktionen: `sin`, `cos`, `tan`, `sqrt`, `cbrt`, `exp`, `ln`, `log`, `abs`; Konstanten `pi`, `e`
  - Dezimalpunkt: `0.5*x`, nicht `0,5*x`
- `color` (optional): `"blue"`, `"red"`, `"green"`, `"yellow"`, `"purple"`. `label` (optional, höchstens 60 Zeichen), `domain` (optional) `[von, bis]`.
- `points` (optional, höchstens 20): Punkte mit `x`, `y`, `label` (höchstens 40 Zeichen).
- `grid` weglassen (Standard: Gitter an).
- **Gleicher Maßstab:** Eine Einheit ist in x- und y-Richtung gleich lang, die Kästchen sind immer quadratisch. Ohne Achsen ist ein Kästchen genau 1 Einheit (bis 20 Einheiten Breite bzw. Höhe) – gut zum Abzählen. Das Seitenverhältnis des Graphen ist also genau (xmax − xmin) : (ymax − ymin). Sehr flache oder sehr hohe Ausschnitte vermeiden (Verhältnis zwischen 1 : 2 und 2 : 1).

**Geometrie:** Für Figuren gibt es Strecken und Vielecke; `functions` darf dann leer sein. Mit `"axes": false` werden die Achsen ausgeblendet, das Kästchengitter bleibt (wie auf Kästchenpapier).

```json
{
  "kind": "graph",
  "viewport": [0, 8, 0, 6],
  "axes": false,
  "functions": [],
  "polygons": [
    {
      "points": [
        [1, 1],
        [6, 1],
        [6, 4],
        [1, 4]
      ],
      "fill": true,
      "color": "blue",
      "label": "R"
    }
  ],
  "segments": [
    { "from": [1, 1], "to": [6, 4], "color": "red" },
    { "from": [7, 1], "to": [7, 5], "dashed": true, "label": "h" }
  ]
}
```

- `segments` (optional, höchstens 40): Strecken von `from` `[x, y]` bis `to` `[x, y]` – auch senkrecht. `color` (wie bei Funktionen), `dashed: true` für gestrichelt, `label` (höchstens 40 Zeichen).
- `polygons` (optional, höchstens 10): Vielecke mit 3–20 Ecken in `points` (Liste von `[x, y]`, in Umlaufreihenfolge; die letzte Ecke wird automatisch mit der ersten verbunden). `fill: true` färbt die Fläche blass, `color`, `label` wie oben.
- `axes` (optional): `false` blendet die Achsen samt Beschriftung aus. Weglassen = Achsen an.

---

## 7. Checkliste vor der Ausgabe

- [ ] `"format": "quizel"`, `"version": 1`, `title`, `tags` (Klasse, Fach, Thema), `settings` unverändert übernommen
- [ ] Jede Frage hat eine eindeutige `id` (`q1`, `q2`, …) und einen der 11 Typen
- [ ] Grenzen eingehalten (Anzahl Optionen, Elemente, Zeichenlängen)
- [ ] `mc` mit `multi: false` hat genau **eine** richtige Antwort; falsche Antworten haben `feedback`
- [ ] `number`: eine Lösung je Feld, Punkte als `[x, y]`, `unordered` bei Nullstellen
- [ ] `finderror`: `errorLine` zählt ab **0**
- [ ] `pin`: alle Ziele im `viewport`, `maxPins` ≥ Anzahl Ziele
- [ ] `slider`: Lösung zwischen `min` und `max` und mit `step` erreichbar
- [ ] Terme in Rechen-Syntax (`2*x^3`), Formeln in Texten mit KaTeX und **doppelten Backslashes**
- [ ] Längere Formeln/Funktionsterme im Aufgabentext und in der Erklärung abgesetzt mit `$$…$$`
- [ ] Alle Lösungen nachgerechnet
- [ ] Unterthemen-`tags` je Frage einheitlich geschrieben
- [ ] Ausgabe: ein einziger `json`-Codeblock, gültiges JSON
