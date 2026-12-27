import { lazy, Suspense, useState } from 'react'
import { ANIMALS, defaultTeams } from '../../core/animals'
import {
  Animal,
  ANSWER_STYLES,
  AnswerTile,
  Button,
  Card,
  Highlight,
  Input,
  Loading,
  ResultBadge,
  Segmented,
  Sticker,
  Toast,
  Toggle,
  TONES,
  toneStyle,
  type Tone,
} from '../../ui'
import { useNotice } from '../../ui/useNotice'
import { useAuth } from '../auth/AuthContext'
import { ServerTimeCheck } from './ServerTimeCheck'
import styles from './Styleguide.module.css'

const BUTTON_TONES: Tone[] = ['yellow', 'red', 'blue', 'green', 'paper']
const SPACES = ['s1', 's2', 's3', 's4', 's5', 's6', 's7']
const SAMPLE_ANSWERS = [
  'f(x) → +∞',
  'f(x) → −∞',
  'f(x) → 0',
  'nicht bestimmbar',
  'f(x) → 1',
  'f(x) → −1',
]

/** Referenz aller Grundkomponenten und Tokens (ohne Anmeldung; „Verbindung“ nur für die Lehrkraft). */
export function StyleguidePage() {
  const { isTeacher } = useAuth()
  const [beamer, setBeamer] = useState(false)
  const [selected, setSelected] = useState<number | null>(1)
  const [pin, setPin] = useState('')
  const [toggle, setToggle] = useState(true)
  const [notice, setNotice] = useNotice()
  const [choice, setChoice] = useState<'every' | 'end' | 'never'>('every')

  return (
    <div className={[styles.page, beamer && 'beamer'].filter(Boolean).join(' ')}>
      <div className={styles.intro}>
        <div>
          <h1>
            Style<Highlight>guide</Highlight>
          </h1>
          <p className={styles.muted}>Soft Brutalism – alle Grundbausteine von Quizel.</p>
        </div>
        <Button
          tone={beamer ? 'blue' : 'paper'}
          onClick={() => setBeamer((b) => !b)}
          aria-pressed={beamer}
        >
          {beamer ? 'Beamer-Darstellung an' : 'Beamer-Darstellung aus'}
        </Button>
      </div>

      {isTeacher && (
        <section className={styles.section}>
          <h2>Verbindung</h2>
          <ServerTimeCheck />
        </section>
      )}

      <section className={styles.section}>
        <h2>Farben</h2>
        <div className={styles.grid}>
          {TONES.map((t) => (
            <div key={t} className={styles.swatch}>
              <div className={styles.swatchColor} style={toneStyle(t)} />
              <div className={styles.swatchLabel}>
                <strong>{t}</strong>
                <code>--{t}</code>
              </div>
            </div>
          ))}
          {(['ink', 'muted'] as const).map((t) => (
            <div key={t} className={styles.swatch}>
              <div className={styles.swatchColor} style={{ ['--tone' as string]: `var(--${t})` }} />
              <div className={styles.swatchLabel}>
                <strong>{t}</strong>
                <code>--{t}</code>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <h2>Schrift</h2>
        <Card className={styles.typeSample}>
          <h1>Überschrift 1</h1>
          <h2>Überschrift 2</h2>
          <h3>Überschrift 3</h3>
          <p>
            Fließtext in Lexend. Entscheidend ist der Summand mit dem{' '}
            <Highlight>höchsten Exponenten</Highlight>.
          </p>
          <p className={styles.muted}>Sekundärtext in --muted.</p>
          <span className={styles.pin}>482 913</span>
        </Card>
      </section>

      <section className={styles.section}>
        <h2>Abstände</h2>
        <div className={styles.spacing}>
          {SPACES.map((s) => (
            <div key={s} className={styles.spaceBox}>
              <span style={{ width: `var(--${s})`, height: `var(--${s})` }} />
              <code>--{s}</code>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <h2>Buttons</h2>
        <div className={styles.row}>
          {BUTTON_TONES.map((t) => (
            <Button key={t} tone={t}>
              {t}
            </Button>
          ))}
          <Button disabled>deaktiviert</Button>
        </div>
        <div className={styles.row}>
          <Button size="sm">Klein</Button>
          <Button>Normal</Button>
          <Button size="lg">Weiter</Button>
          <Button tone="blue">Akzent</Button>
          <Button tone="paper">Nebenaktion</Button>
          <Button tone="red-soft">Entfernen</Button>
        </div>
        <div className={styles.blockDemo}>
          <Button size="lg" block>
            Antwort abgeben
          </Button>
        </div>
      </section>

      <section className={styles.section}>
        <h2>Karten</h2>
        <div className={styles.grid2}>
          <Card>
            <h3>Papier</h3>
            <p>Standard-Karte auf --paper.</p>
          </Card>
          <Card tone="yellow-soft">
            <h3>Pastell</h3>
            <p>Karten können jede Füllfarbe tragen.</p>
          </Card>
          <Card tone="blue" pop>
            <h3>Plopp</h3>
            <p>Mit kurzer Erscheinungs-Animation.</p>
          </Card>
        </div>
      </section>

      <section className={styles.section}>
        <h2>Eingabefelder</h2>
        <div className={styles.grid2}>
          <Input label="Spitzname" placeholder="z. B. Schlauer Igel" hint="2–20 Zeichen" />
          <Input label="Spitzname" defaultValue="X" error="Der Name ist zu kurz." />
          <Input
            label="Spiel-PIN"
            mono
            inputMode="numeric"
            placeholder="000000"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
          <Input label="Deaktiviert" disabled defaultValue="gesperrt" />
        </div>
      </section>

      <section className={styles.section}>
        <h2>Schalter &amp; Auswahl</h2>
        <div className={styles.grid2}>
          <div>
            <Toggle
              label="Punkte"
              hint="Punkte, Rangliste und Podium."
              checked={toggle}
              onChange={setToggle}
            />
            <Toggle label="Deaktiviert" checked={false} disabled onChange={() => undefined} />
          </div>
          <Segmented
            label="Rangliste zeigen"
            value={choice}
            onChange={setChoice}
            options={[
              { value: 'every', label: 'nach jeder Frage' },
              { value: 'end', label: 'nur am Ende' },
              { value: 'never', label: 'nie' },
            ]}
          />
        </div>
      </section>

      <section className={styles.section}>
        <h2>Laden &amp; Meldungen</h2>
        <div className={styles.grid2}>
          <Loading shape="rows" count={2} />
          <div>
            <Button tone="paper" onClick={() => setNotice('„EF Mathe“ wurde gespeichert.')}>
              Meldung zeigen
            </Button>
            <Toast>{notice}</Toast>
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <h2>Sticker &amp; Ergebnisse</h2>
        <div className={styles.row}>
          <Sticker>Neu abstimmen</Sticker>
          <Sticker tone="blue" rotate={2}>
            Füchse
          </Sticker>
          <Sticker tone="green" rotate={-1}>
            +850 Punkte
          </Sticker>
          <Sticker tone="sand" rotate={3}>
            anonym
          </Sticker>
          <Sticker tone="red-soft" size="lg" rotate={-3}>
            Runde 2
          </Sticker>
        </div>
        <div className={styles.row}>
          <ResultBadge kind="correct" />
          <ResultBadge kind="partial" />
          <ResultBadge kind="wrong" />
        </div>
      </section>

      <section className={styles.section}>
        <h2>Tiere</h2>
        <p className={styles.muted}>
          16 eigene Piktogramme für Teams und Avatare; die ersten acht sind die Standard-Teams.
        </p>
        <ul className={styles.animals}>
          {ANIMALS.map((a) => (
            <li key={a.key}>
              <Animal kind={a.key} size={72} title={a.name} />
              <span>{a.name}</span>
            </li>
          ))}
        </ul>
        <div className={styles.row}>
          {defaultTeams(8).map((t, i) => (
            <Sticker key={t.icon} tone={t.color} rotate={(i % 3) - 1}>
              <Animal kind={t.icon} color="var(--paper)" size="1.6em" />
              {t.name}
            </Sticker>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <h2>Antwortoptionen</h2>
        <p className={styles.muted}>
          Immer Farbe + Buchstabe – auch ohne Farbsehen unterscheidbar.
        </p>
        <div className={styles.row}>
          {ANSWER_STYLES.map((a) => (
            <Sticker key={a.letter} tone={a.tone} rotate={0}>
              {a.letter}
            </Sticker>
          ))}
        </div>
        <div className={styles.answers}>
          {SAMPLE_ANSWERS.map((text, i) => (
            <AnswerTile
              key={text}
              index={i}
              selected={selected === i}
              onClick={() => setSelected(selected === i ? null : i)}
            >
              {text}
            </AnswerTile>
          ))}
        </div>
        <div className={styles.answers}>
          {SAMPLE_ANSWERS.slice(0, 4).map((text, i) => (
            <AnswerTile key={text} index={i} selected={i === 1} dimmed={i !== 1} disabled>
              {text}
            </AnswerTile>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <h2>Funktionsgraphen</h2>
        <p className={styles.muted}>Handy (links) und Beamer (rechts, kräftigere Linien).</p>
        <Suspense fallback={<p className={styles.muted}>Graphen werden geladen …</p>}>
          <GraphSamples />
        </Suspense>
      </section>
    </div>
  )
}

// Graphen erst bei Bedarf laden (mathjs/JSXGraph sind groß)
const GraphSamples = lazy(() => import('./GraphSamples'))
