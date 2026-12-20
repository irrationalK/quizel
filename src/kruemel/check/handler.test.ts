import { describe, expect, it, vi } from 'vitest'
import { handleCheck, RpcError, type CheckDeps } from './handler'
import { createServer } from './server'

const ASSIGNMENT = '11111111-2222-4333-8444-555555555555'
const question = {
  id: 'q1',
  type: 'truefalse',
  prompt: 'Stimmt das?',
  correct: true,
  feedbackWrong: 'Schau noch mal.',
  explanation: 'Darum.',
}

function fakeDeps(attempts: { attempt: number; closed: boolean }[] = []) {
  const calls: { name: string; args: Record<string, unknown> }[] = []
  const deps: CheckDeps = {
    getUser: async (token) => (token === 'gut' ? { id: 'user-1' } : null),
    rpc: async (name, args) => {
      calls.push({ name, args })
      if (name === 'kruemel_attempt_context') return { student_id: 's', question, attempts }
      const closed = args.p_correctness === 1 || attempts.length === 1
      return { attempt: attempts.length + 1, correctness: args.p_correctness, closed, late: false }
    },
  }
  return { deps, calls }
}

const body = (payload: unknown) => ({ assignmentId: ASSIGNMENT, questionIndex: 0, payload })

describe('kruemel-check', () => {
  it('ohne gültige Sitzung: 401', async () => {
    const { deps } = fakeDeps()
    expect(await handleCheck(null, body({ value: true }), deps)).toEqual({
      status: 401,
      body: { error: 'not_signed_in' },
    })
    expect((await handleCheck('schlecht', body({ value: true }), deps)).status).toBe(401)
  })

  it('ungültige Anfrage bzw. Antwort: 400, nichts gespeichert', async () => {
    const { deps, calls } = fakeDeps()
    expect((await handleCheck('gut', { assignmentId: 'x' }, deps)).status).toBe(400)
    const r = await handleCheck('gut', body({ value: 'ja' }), deps)
    expect(r).toEqual({ status: 400, body: { error: 'answer_invalid' } })
    expect(calls.map((c) => c.name)).toEqual(['kruemel_attempt_context'])
  })

  it('falsch im 1. Versuch: Rückmeldung ohne Lösung', async () => {
    const { deps, calls } = fakeDeps()
    const r = await handleCheck('gut', body({ value: false }), deps)
    expect(r).toEqual({
      status: 200,
      body: {
        attempt: 1,
        correctness: 0,
        feedback: 'Schau noch mal.',
        closed: false,
        late: false,
        reveal: null,
      },
    })
    // Kind kommt aus der Sitzung, nie aus der Anfrage
    expect(calls[1].args).toMatchObject({ p_user_id: 'user-1', p_assignment_id: ASSIGNMENT })
  })

  it('abgeschlossen: Lösung und Erklärung', async () => {
    const { deps } = fakeDeps([{ attempt: 1, closed: false }])
    const r = await handleCheck('gut', body({ value: false }), deps)
    expect(r.body).toMatchObject({
      attempt: 2,
      closed: true,
      reveal: { solution: true, explanation: 'Darum.' },
    })
  })

  it('Fehler der Datenbank werden übersetzt', async () => {
    const { deps } = fakeDeps()
    deps.rpc = async () => {
      throw new RpcError('assignment_not_found')
    }
    expect(await handleCheck('gut', body({ value: true }), deps)).toEqual({
      status: 404,
      body: { error: 'assignment_not_found' },
    })
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    deps.rpc = async () => {
      throw new Error('kaputt')
    }
    expect((await handleCheck('gut', body({ value: true }), deps)).status).toBe(500)
    spy.mockRestore()
  })

  it('HTTP: CORS, nur POST, Token aus dem Header', async () => {
    const { deps } = fakeDeps()
    const serve = createServer({ url: '', anonKey: '', serviceKey: '' }, deps)
    const pre = await serve(new Request('https://x/', { method: 'OPTIONS' }))
    expect(pre.status).toBe(204)
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect((await serve(new Request('https://x/'))).status).toBe(405)
    const res = await serve(
      new Request('https://x/', {
        method: 'POST',
        headers: { Authorization: 'Bearer gut' },
        body: JSON.stringify(body({ value: true })),
      }),
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ correctness: 1, closed: true })
  })
})

describe('Supabase-Anbindung per fetch', () => {
  it('fragt die Sitzung ab und ruft RPCs mit dem Server-Schlüssel', async () => {
    const seen: { url: string; headers: Record<string, string>; body?: string }[] = []
    const fakeFetch = (async (url: string, init?: RequestInit) => {
      seen.push({
        url,
        headers: init?.headers as Record<string, string>,
        body: init?.body as string,
      })
      if (url.endsWith('/auth/v1/user')) return Response.json({ id: 'user-1' })
      if (url.endsWith('kruemel_attempt_context')) {
        return Response.json({ message: 'not_signed_in' }, { status: 400 })
      }
      return Response.json(null)
    }) as typeof fetch
    const serve = createServer({
      url: 'https://proj.supabase.co/',
      anonKey: 'sb_publishable_x',
      serviceKey: 'sb_secret_y',
      fetch: fakeFetch,
    })
    const res = await serve(
      new Request('https://x/', {
        method: 'POST',
        headers: { Authorization: 'Bearer tok' },
        body: JSON.stringify(body({ value: true })),
      }),
    )
    expect(res.status).toBe(401)
    expect(seen[0]).toMatchObject({
      url: 'https://proj.supabase.co/auth/v1/user',
      headers: { apikey: 'sb_publishable_x', Authorization: 'Bearer tok' },
    })
    expect(seen[1].url).toBe('https://proj.supabase.co/rest/v1/rpc/kruemel_attempt_context')
    // neuer Secret-Key: nur als apikey, nicht als Bearer-Token
    expect(seen[1].headers).toMatchObject({ apikey: 'sb_secret_y' })
    expect(seen[1].headers.Authorization).toBeUndefined()
  })
})
