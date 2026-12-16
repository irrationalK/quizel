import { afterEach, describe, expect, it } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import {
  AUTH_ERROR_KEY,
  AUTH_NOTICE_KEY,
  authErrorMessage,
  handleAuthRedirect,
  isAccountSession,
} from './auth'

describe('isAccountSession', () => {
  it('unterscheidet E-Mail-Konto und anonyme SuS', () => {
    expect(isAccountSession(null)).toBe(false)
    expect(isAccountSession({ user: { is_anonymous: true } } as Session)).toBe(false)
    expect(isAccountSession({ user: { is_anonymous: false } } as Session)).toBe(true)
  })
})

describe('authErrorMessage', () => {
  it('übersetzt bekannte Fehler', () => {
    expect(authErrorMessage({ code: 'invalid_credentials', message: '', status: 400 })).toBe(
      'E-Mail oder Passwort ist falsch.',
    )
  })

  it('übersetzt Fehler beim Registrieren', () => {
    expect(authErrorMessage({ code: 'user_already_exists', message: '', status: 422 })).toMatch(
      /schon ein Konto/,
    )
    expect(
      authErrorMessage({ code: 'email_address_not_authorized', message: '', status: 400 }),
    ).toMatch(/Bestätigungs-Mail/)
  })

  it('erkennt fehlende Verbindung', () => {
    expect(authErrorMessage({ code: undefined, message: 'Failed to fetch', status: 0 })).toMatch(
      /Keine Verbindung/,
    )
  })

  it('liefert sonst einen allgemeinen Text', () => {
    expect(authErrorMessage({ code: 'unexpected', message: 'x', status: 500 })).toMatch(
      /nicht geklappt/,
    )
  })
})

describe('handleAuthRedirect', () => {
  afterEach(() => {
    window.location.hash = ''
    sessionStorage.clear()
  })

  it('lässt normale Routen unverändert', async () => {
    window.location.hash = '#/styleguide'
    await handleAuthRedirect()
    expect(window.location.hash).toBe('#/styleguide')
  })

  it('leitet abgelaufene Links mit Hinweis zum Login', async () => {
    window.location.hash =
      '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid'
    await handleAuthRedirect()
    expect(window.location.hash).toBe('#/login')
    expect(sessionStorage.getItem(AUTH_ERROR_KEY)).toMatch(/abgelaufen/)
  })

  it('führt den ersten Link beim E-Mail-Wechsel zur Konto-Seite', async () => {
    window.location.hash =
      '#message=Confirmation+link+accepted.+Please+proceed+to+confirm+link+sent+to+the+other+email'
    await handleAuthRedirect()
    expect(window.location.hash).toBe('#/host/konto')
    expect(sessionStorage.getItem(AUTH_NOTICE_KEY)).toBe('email-change-partial')
  })

  it('meldet den abgeschlossenen E-Mail-Wechsel', async () => {
    window.location.hash = '#access_token=abc&refresh_token=def&type=email_change'
    await handleAuthRedirect()
    expect(window.location.hash).toBe('#/host/konto')
    expect(sessionStorage.getItem(AUTH_NOTICE_KEY)).toBe('email-changed')
  })

  it('führt Passwort-Links zur Seite „Neues Passwort“', async () => {
    window.location.hash = '#access_token=abc&refresh_token=def&type=recovery'
    await handleAuthRedirect()
    expect(window.location.hash).toBe('#/login/neues-passwort')
  })
})
