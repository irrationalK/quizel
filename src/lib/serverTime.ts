import {
  estimateClockOffset,
  parseServerTimestamp,
  roundTrip,
  type ClockSample,
} from '../core/clock'
import { requireSupabase } from './supabase'

export type ClockMeasurement = { offsetMs: number; roundTripMs: number; samples: number }

/** Fragt einmal `server_now()` ab und misst dabei die Laufzeit. */
async function sample(): Promise<ClockSample> {
  const client = requireSupabase()
  const sentAt = Date.now()
  const { data, error } = await client.rpc('server_now')
  const receivedAt = Date.now()
  if (error) throw new Error(`server_now() fehlgeschlagen: ${error.message}`)
  if (typeof data !== 'string') throw new Error('server_now() lieferte keinen Zeitstempel')
  return { sentAt, receivedAt, serverTime: parseServerTimestamp(data) }
}

/** Bestimmt die Uhrabweichung (Server − Gerät) aus mehreren Messungen. */
export async function measureClockOffset(rounds = 3): Promise<ClockMeasurement> {
  const samples: ClockSample[] = []
  for (let i = 0; i < rounds; i++) {
    samples.push(await sample())
  }
  const offsetMs = estimateClockOffset(samples)
  const roundTripMs = Math.min(...samples.map(roundTrip))
  return { offsetMs, roundTripMs, samples: samples.length }
}
