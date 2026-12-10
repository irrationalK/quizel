/// <reference types="node" />
/**
 * Lasttest gegen das ECHTE Supabase-Projekt (CLAUDE.md 12):
 * N simulierte SuS treten einem Spiel bei und beantworten jede Frage zufällig.
 *
 *   npm run simulate -- --pin 123456 --players 30
 *
 * Auch Teamspiele: „SuS wählen“ (zufälliges Team) und Team-Listen (nächstes freies Kürzel).
 * Optionen: --pin (Pflicht), --players (Standard 30), --answer-rate 0.9 (Anteil, der antwortet),
 * --team-agreement 0.6 (Teamrunde: Anteil, der sich in Runde 2 der Team-Mehrheit anschließt;
 * die übrigen antworten zufällig). Die Verteilung je Team wird mit den eigenen Antworten verglichen.
 * Liest VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY aus .env.local bzw. der Umgebung.
 * Nur öffentliche URL und anon-Schlüssel – wie ein Handy.
 *
 * Anonyme Anmeldungen sind je IP begrenzt. Die Sitzungen werden deshalb in
 * .simulate-sessions.json (nicht im Repository) gemerkt und beim nächsten Lauf wiederverwendet.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { correctedNow } from '../src/core/clock'
import { createPlayerBackend } from '../src/lib/gameBackend'
import { measureClockOffset } from '../src/lib/serverTime'
import { formatReport, simulatePlayers } from '../src/lib/simulation'

const SESSIONS_FILE = '.simulate-sessions.json'

function exit(message: string, code = 2): never {
  console.error(message)
  process.exit(code)
}

const { values } = parseArgs({
  options: {
    pin: { type: 'string' },
    players: { type: 'string', default: '30' },
    'answer-rate': { type: 'string', default: '1' },
    'team-agreement': { type: 'string', default: '0.6' },
  },
})
const pin = (values.pin ?? '').replace(/\s/g, '')
const count = Number(values.players)
const answerRate = Number(values['answer-rate'])
const teamAgreement = Number(values['team-agreement'])
if (!/^\d{6}$/.test(pin)) exit('Bitte die PIN angeben: npm run simulate -- --pin 123456')
if (!Number.isInteger(count) || count < 1 || count > 200) exit('--players: 1 bis 200')
if (!(answerRate >= 0 && answerRate <= 1)) exit('--answer-rate: Zahl zwischen 0 und 1')
if (!(teamAgreement >= 0 && teamAgreement <= 1)) exit('--team-agreement: Zahl zwischen 0 und 1')

const url = process.env.VITE_SUPABASE_URL?.trim()
const key = process.env.VITE_SUPABASE_ANON_KEY?.trim()
if (!url || !key) {
  exit('VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY fehlen (.env.local oder Umgebung).')
}

// --- Sitzungen merken -------------------------------------------------------
type Saved = { url: string; tokens: (string | null)[] }
const saved: Saved = (() => {
  try {
    const data = JSON.parse(readFileSync(SESSIONS_FILE, 'utf8')) as Saved
    if (data.url === url && Array.isArray(data.tokens)) return data
  } catch {
    // keine oder unlesbare Datei: neu anfangen
  }
  return { url, tokens: [] }
})()
const saveSessions = () => writeFileSync(SESSIONS_FILE, JSON.stringify(saved))

const clients: SupabaseClient[] = []
let rateLimited = false

async function signIn(i: number): Promise<SupabaseClient> {
  const client = createClient(url!, key!, {
    auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false },
  })
  clients.push(client)
  // Refresh-Token rotieren: immer den neuesten merken
  client.auth.onAuthStateChange((_event, session) => {
    if (session) saved.tokens[i] = session.refresh_token
  })
  const token = saved.tokens[i]
  if (token) {
    const { data } = await client.auth.refreshSession({ refresh_token: token })
    if (data.session) return client
  }
  const { error } = await client.auth.signInAnonymously()
  if (error) {
    if (error.status === 429 || error.code === 'over_request_rate_limit') rateLimited = true
    throw new Error(`Anmeldung fehlgeschlagen: ${error.message}`)
  }
  return client
}

// --- Los geht's --------------------------------------------------------------
const controller = new AbortController()
process.on('SIGINT', () => {
  if (controller.signal.aborted) process.exit(130)
  console.log('\nAbbruch – werte aus … (nochmal Strg+C zum sofortigen Beenden)')
  controller.abort()
})

console.log(`Simuliere ${count} Spieler für PIN ${pin} …`)
const probe = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const clock = await measureClockOffset(3, probe).catch((e: Error) => exit(e.message))
console.log(`Uhrabweichung zum Server: ${Math.round(clock.offsetMs)} ms`)

const report = await simulatePlayers({
  pin,
  players: count,
  createPlayer: async (i) => createPlayerBackend(await signIn(i)),
  now: () => correctedNow(clock.offsetMs),
  answerRate,
  teamAgreement,
  signal: controller.signal,
  log: (line) => console.log(line),
})
saveSessions()
console.log(formatReport(report))
if (rateLimited) {
  console.log(
    'Hinweis: Supabase hat anonyme Anmeldungen begrenzt. Grenze unter Authentication → Rate Limits ' +
      'erhöhen oder später erneut starten (gemerkte Sitzungen werden wiederverwendet).',
  )
}
await Promise.all(clients.map((c) => c.removeAllChannels()))
process.exit(report.errors.length === 0 ? 0 : 1)
