import { useState } from 'react'
import { correctedNow } from '../../core/clock'
import { isSupabaseConfigured } from '../../lib/supabase'
import { measureClockOffset, type ClockMeasurement } from '../../lib/serverTime'
import { Button, Card, ResultBadge, Sticker } from '../../ui'
import styles from './Styleguide.module.css'

type State =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ok'; result: ClockMeasurement }
  | { kind: 'error'; message: string }

/** Prüft die Verbindung zu Supabase über die RPC `server_now()`. */
export function ServerTimeCheck() {
  const [state, setState] = useState<State>({ kind: 'idle' })

  async function run() {
    setState({ kind: 'loading' })
    try {
      setState({ kind: 'ok', result: await measureClockOffset(3) })
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error ? e.message : String(e) })
    }
  }

  return (
    <Card className={styles.status}>
      <h3>Serverzeit</h3>
      {!isSupabaseConfigured ? (
        <>
          <Sticker tone="red-soft">nicht konfiguriert</Sticker>
          <p className={styles.muted}>
            VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY fehlen in diesem Build.
          </p>
        </>
      ) : (
        <>
          <div className={styles.row}>
            <Button tone="blue" onClick={run} disabled={state.kind === 'loading'}>
              {state.kind === 'loading' ? 'Messe …' : 'server_now() abfragen'}
            </Button>
          </div>
          {state.kind === 'ok' && (
            <>
              <ResultBadge kind="correct" label="Verbunden" />
              <dl className={styles.kv}>
                <dt>Serverzeit</dt>
                <dd>{new Date(correctedNow(state.result.offsetMs)).toLocaleTimeString('de-DE')}</dd>
                <dt>Abweichung</dt>
                <dd>
                  {state.result.offsetMs > 0 ? '+' : ''}
                  {state.result.offsetMs} ms
                </dd>
                <dt>Laufzeit</dt>
                <dd>{state.result.roundTripMs} ms</dd>
              </dl>
            </>
          )}
          {state.kind === 'error' && (
            <>
              <ResultBadge kind="wrong" label="Fehler" />
              <p className={styles.muted}>{state.message}</p>
            </>
          )}
        </>
      )}
    </Card>
  )
}
