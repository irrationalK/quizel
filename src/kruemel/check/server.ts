// HTTP-Schicht der Edge Function kruemel-check (Web-Standard: Request → Response).
// Spricht Supabase nur per fetch an (Auth und PostgREST), damit das Bündel ohne
// weitere Abhängigkeiten in Deno läuft.
import { handleCheck, RpcError, type CheckDeps } from './handler'

export type ServerEnv = {
  url: string
  /** öffentlicher Schlüssel (anon/publishable) für die Abfrage der Sitzung */
  anonKey: string
  /** service_role-/secret-Schlüssel – nur in den Secrets der Funktion */
  serviceKey: string
  fetch?: typeof fetch
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  })
}

/** Neue Schlüssel (sb_…) sind keine JWTs und gehören nur in den apikey-Header. */
function keyHeaders(key: string): Record<string, string> {
  return key.startsWith('eyJ') ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key }
}

export function supabaseDeps(env: ServerEnv): CheckDeps {
  const doFetch = env.fetch ?? fetch
  const base = env.url.replace(/\/+$/, '')
  return {
    async getUser(token) {
      const res = await doFetch(`${base}/auth/v1/user`, {
        headers: { apikey: env.anonKey, Authorization: `Bearer ${token}` },
      })
      if (!res.ok) return null
      const user = (await res.json()) as { id?: string }
      return typeof user.id === 'string' ? { id: user.id } : null
    },
    async rpc(name, args) {
      const res = await doFetch(`${base}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: { ...keyHeaders(env.serviceKey), 'Content-Type': 'application/json' },
        body: JSON.stringify(args),
      })
      const data: unknown = await res.json().catch(() => null)
      if (!res.ok) {
        const message = (data as { message?: string } | null)?.message ?? `HTTP ${res.status}`
        throw new RpcError(message)
      }
      return data
    },
  }
}

export function createServer(env: ServerEnv, deps: CheckDeps = supabaseDeps(env)) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
    if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' })
    const auth = req.headers.get('Authorization') ?? ''
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : null
    const body: unknown = await req.json().catch(() => null)
    const result = await handleCheck(token, body, deps)
    return json(result.status, result.body)
  }
}
