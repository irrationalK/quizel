import type { AuthError, Session, SupabaseClient } from '@supabase/supabase-js'
import { requireSupabase, supabase } from './supabase'

/** Mit E-Mail-Konto angemeldet (nicht anonym; SuS nutzen Anonymous Sign-In). */
export function isAccountSession(session: Session | null): boolean {
  return Boolean(session && !session.user.is_anonymous)
}

/**
 * Steht das angemeldete Konto auf der Freigabeliste der Lehrkräfte?
 * (Registrierungen müssen für anonyme SuS erlaubt bleiben – ein Konto allein reicht nicht.)
 */
export async function checkTeacher(): Promise<boolean> {
  if (!supabase) return false
  const { data, error } = await supabase.rpc('is_teacher')
  return !error && data === true
}

/** Übersetzt Fehler von Supabase Auth in verständliche deutsche Texte. */
export function authErrorMessage(error: Pick<AuthError, 'code' | 'message' | 'status'>): string {
  switch (error.code) {
    case 'invalid_credentials':
      return 'E-Mail oder Passwort ist falsch.'
    case 'email_not_confirmed':
      return 'Die E-Mail-Adresse ist noch nicht bestätigt.'
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Zu viele Versuche. Bitte in ein paar Minuten erneut probieren.'
    case 'weak_password':
      return 'Das Passwort ist zu schwach. Bitte mindestens 8 Zeichen verwenden.'
    case 'reauthentication_needed':
      return 'Bitte melde dich ab und wieder an, dann klappt es.'
    case 'same_password':
      return 'Das neue Passwort muss sich vom bisherigen unterscheiden.'
    case 'session_not_found':
    case 'session_expired':
      return 'Die Sitzung ist abgelaufen. Bitte erneut anmelden.'
    case 'user_already_exists':
    case 'email_exists':
      return 'Zu dieser E-Mail-Adresse gibt es schon ein Konto. Bitte anmelden.'
    case 'email_address_invalid':
      return 'Diese E-Mail-Adresse ist ungültig.'
    case 'email_address_not_authorized':
      return (
        'An diese Adresse kann gerade keine Bestätigungs-Mail verschickt werden. ' +
        'Bitte die Administration informieren (E-Mail-Versand in Supabase einrichten).'
      )
    case 'signup_disabled':
    case 'email_provider_disabled':
      return 'Registrieren ist gerade nicht möglich.'
    case 'anonymous_provider_disabled':
      return 'Anonyme Anmeldung ist im Supabase-Projekt nicht aktiviert.'
  }
  if (error.status === 0 || /fetch/i.test(error.message)) {
    return 'Keine Verbindung zum Server. Bitte Internetverbindung prüfen.'
  }
  return 'Das hat nicht geklappt. Bitte noch einmal versuchen.'
}

export class AuthFailure extends Error {}

function fail(error: AuthError): never {
  throw new AuthFailure(authErrorMessage(error))
}

export async function signInTeacher(email: string, password: string): Promise<void> {
  const { error } = await requireSupabase().auth.signInWithPassword({
    email: email.trim(),
    password,
  })
  if (error) fail(error)
}

export async function signOut(): Promise<void> {
  const { error } = await requireSupabase().auth.signOut()
  if (error) fail(error)
}

/** Prüft einen Einladungscode, bevor ein Konto angelegt wird. */
export async function checkInviteCode(code: string): Promise<boolean> {
  const { data, error } = await requireSupabase().rpc('check_invite_code', {
    p_code: code.trim(),
  })
  if (error) {
    throw new AuthFailure(
      /fetch/i.test(error.message)
        ? 'Keine Verbindung zum Server. Bitte Internetverbindung prüfen.'
        : 'Der Einladungscode konnte nicht geprüft werden.',
    )
  }
  return data === true
}

/**
 * Lehrkraft-Konto mit Einladungscode anlegen. Die Datenbank prüft den Code noch einmal
 * und schaltet das Konto frei. Ergebnis: `confirm` = Bestätigungs-Mail wurde verschickt,
 * `signed-in` = sofort angemeldet (falls „Confirm email“ ausgeschaltet ist).
 */
export async function signUpTeacher(
  email: string,
  password: string,
  inviteCode: string,
): Promise<'confirm' | 'signed-in'> {
  const { data, error } = await requireSupabase().auth.signUp({
    email: email.trim(),
    password,
    options: {
      emailRedirectTo: authRedirectUrl(),
      data: { invite_code: inviteCode.trim() },
    },
  })
  if (error) fail(error)
  return data.session ? 'signed-in' : 'confirm'
}

/**
 * E-Mail-Adresse ändern. Supabase schickt Bestätigungslinks (bei „Secure email change“ an die
 * alte UND die neue Adresse); erst danach gilt die neue Adresse.
 */
export async function changeEmail(email: string): Promise<void> {
  const { error } = await requireSupabase().auth.updateUser(
    { email: email.trim() },
    { emailRedirectTo: authRedirectUrl() },
  )
  if (error) fail(error)
}

/**
 * Passwort ändern: erst das bisherige Passwort prüfen (erneute Anmeldung), dann das neue setzen.
 */
export async function changePassword(current: string, next: string): Promise<void> {
  const client = requireSupabase()
  const { data } = await client.auth.getSession()
  const email = data.session?.user.email
  if (!email) throw new AuthFailure('Bitte melde dich erneut an.')
  const { error: signInError } = await client.auth.signInWithPassword({ email, password: current })
  if (signInError) {
    if (signInError.code === 'invalid_credentials') {
      throw new AuthFailure('Das bisherige Passwort stimmt nicht.')
    }
    fail(signInError)
  }
  const { error } = await client.auth.updateUser({ password: next })
  if (error) fail(error)
}

/** Adresse, auf die der Link aus der „Passwort vergessen“-Mail zurückführt. */
export function authRedirectUrl(): string {
  return window.location.origin + window.location.pathname
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await requireSupabase().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: authRedirectUrl(),
  })
  if (error) fail(error)
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await requireSupabase().auth.updateUser({ password })
  if (error) fail(error)
}

/** SuS: bestehende Sitzung nutzen oder anonym anmelden (Wiedereinstieg nach Neuladen). */
export async function ensureAnonymousSession(
  client: SupabaseClient = requireSupabase(),
): Promise<Session> {
  const { data } = await client.auth.getSession()
  if (data.session) return data.session
  const { data: signedIn, error } = await client.auth.signInAnonymously()
  if (error?.code === 'over_request_rate_limit' || error?.status === 429) {
    // Supabase begrenzt anonyme Anmeldungen je IP – im Schul-WLAN teilen sich alle eine IP
    throw new AuthFailure(
      'Gerade melden sich zu viele Geräte an. Bitte in einer Minute noch einmal versuchen. ' +
        '(Für die Lehrkraft: Grenze in Supabase unter Authentication → Rate Limits erhöhen.)',
    )
  }
  if (error) fail(error)
  if (!signedIn.session) throw new AuthFailure('Anmeldung fehlgeschlagen.')
  return signedIn.session
}

export const AUTH_ERROR_KEY = 'quizel-auth-error'
/** Hinweis für die Konto-Seite nach einem Bestätigungslink zum E-Mail-Wechsel */
export const AUTH_NOTICE_KEY = 'quizel-auth-notice'

/**
 * Verarbeitet Rückleitungen von Supabase Auth (z. B. Link aus „Passwort vergessen“).
 * Supabase hängt Token bzw. Fehler an den #-Teil der Adresse – den nutzt aber auch der
 * HashRouter. Deshalb wird das VOR dem Start des Routers erledigt.
 */
export async function handleAuthRedirect(): Promise<void> {
  const hash = window.location.hash
  if (!/(access_token|error_description|error_code)=|^#message=/.test(hash)) return

  const params = new URLSearchParams(hash.replace(/^#\/?/, ''))
  const base = window.location.pathname + window.location.search

  const errorText = params.get('error_description')
  if (errorText) {
    const expired = params.get('error_code') === 'otp_expired'
    sessionStorage.setItem(
      AUTH_ERROR_KEY,
      expired
        ? 'Der Link ist abgelaufen oder wurde schon benutzt. Bitte einen neuen anfordern.'
        : 'Der Link ist ungültig. Bitte einen neuen anfordern.',
    )
    window.history.replaceState(null, '', base + '#/login')
    return
  }

  // E-Mail-Wechsel: erster von zwei Links bestätigt (noch ohne Token)
  if (!params.get('access_token') && params.get('message')) {
    sessionStorage.setItem(AUTH_NOTICE_KEY, 'email-change-partial')
    window.history.replaceState(null, '', base + '#/host/konto')
    return
  }

  // supabase-js liest die Token selbst aus der Adresse und legt die Sitzung an.
  if (supabase) await supabase.auth.getSession()
  const type = params.get('type')
  if (type === 'email_change') sessionStorage.setItem(AUTH_NOTICE_KEY, 'email-changed')
  const target =
    type === 'recovery'
      ? '#/login/neues-passwort'
      : type === 'email_change'
        ? '#/host/konto'
        : '#/host'
  window.history.replaceState(null, '', base + target)
}
