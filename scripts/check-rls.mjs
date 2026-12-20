// Prüft am ECHTEN Supabase-Projekt als anonyme Schülerin/anonymer Schüler,
// dass geschützte Daten nicht lesbar und nicht direkt beschreibbar sind (CLAUDE.md 12).
// Nutzt nur die öffentliche URL und den anon-/publishable-Schlüssel.
//
//   npm run test:rls            (liest .env.local)
//
// Voraussetzung: „Allow anonymous sign-ins“ ist in Supabase aktiviert.
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_ANON_KEY
if (!url || !key) {
  console.error('VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY fehlen (.env.local oder Umgebung).')
  process.exit(2)
}

const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const fakeId = '00000000-0000-0000-0000-000000000000'
let failed = 0

function report(ok, label, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FEHLER'} ${label}${detail ? ` – ${detail}` : ''}`)
  if (!ok) failed++
}

async function expectNoRows(table) {
  const { data, error } = await client.from(table).select('*').limit(1)
  // Fehler (z. B. permission denied) oder leere Liste sind beide in Ordnung
  report(Boolean(error) || data.length === 0, `${table} nicht lesbar`, error ? error.message : '')
}

async function expectRpcError(fn, args, pattern) {
  const { error } = await client.rpc(fn, args)
  report(
    Boolean(error) && pattern.test(error.message),
    `${fn} abgelehnt`,
    error?.message ?? 'kein Fehler!',
  )
}

// 1. Ohne Anmeldung
{
  const { data, error } = await client.rpc('server_now')
  report(!error && typeof data === 'string', 'server_now() erreichbar', error?.message)
  const lookup = await client.rpc('lookup_game', { p_pin: '000000' })
  report(!lookup.error, 'lookup_game() erreichbar', lookup.error?.message)
  for (const t of [
    'quizzes',
    'quiz_folders',
    'course_lists',
    'games',
    'answers',
    'roster',
    'game_questions',
    'team_round_hints',
    'answer_drafts',
  ]) {
    await expectNoRows(t)
  }
  await expectRpcError(
    'join_game',
    { p_pin: '000000', p_nickname: 'Test' },
    /permission denied|not_authenticated/,
  )
}

// 2. Als anonyme SuS
const { error: signInError } = await client.auth.signInAnonymously()
if (signInError) {
  report(false, 'Anonyme Anmeldung', signInError.message)
} else {
  report(true, 'Anonyme Anmeldung')
  for (const t of [
    'quizzes',
    'quiz_folders',
    'team_presets',
    'course_lists',
    'games',
    'teams',
    'roster',
    'players',
    'answers',
    'game_questions',
    'team_round_hints',
    'answer_drafts',
    'kruemel_students',
    'kruemel_devices',
    'assignments',
    'assignment_questions',
    'assignment_progress',
    'assignment_attempts',
    'assignment_drafts',
  ]) {
    await expectNoRows(t)
  }

  const hint = await client.from('team_round_hints').insert({
    game_id: fakeId,
    question_index: 0,
    team_id: fakeId,
    hint: {},
  })
  report(
    Boolean(hint.error),
    'team_round_hints nicht beschreibbar',
    hint.error?.message ?? 'Einfügen gelang!',
  )

  const draft = await client.from('answer_drafts').insert({
    game_id: fakeId,
    player_id: fakeId,
    question_index: 0,
    round: 1,
    payload: {},
  })
  report(
    Boolean(draft.error),
    'answer_drafts nicht direkt beschreibbar',
    draft.error?.message ?? 'Einfügen gelang!',
  )
  await expectRpcError(
    'promote_drafts',
    { p_game_id: fakeId, p_question_index: 0, p_round: 1 },
    /forbidden/,
  )

  const teacher = await client.rpc('is_teacher')
  report(
    !teacher.error && teacher.data === false,
    'Anonyme SuS sind keine Lehrkraft',
    teacher.error?.message,
  )

  const quiz = await client.from('quizzes').insert({ title: 'hack' })
  report(
    Boolean(quiz.error),
    'quizzes nicht beschreibbar',
    quiz.error?.message ?? 'Einfügen gelang!',
  )

  const answer = await client.from('answers').insert({
    game_id: fakeId,
    player_id: fakeId,
    question_index: 0,
    payload: {},
  })
  report(
    Boolean(answer.error),
    'answers nicht direkt beschreibbar',
    answer.error?.message ?? 'Einfügen gelang!',
  )

  await expectRpcError(
    'create_game',
    { p_quiz_id: fakeId, p_mode: 'single', p_settings: {} },
    /forbidden/,
  )
  await expectRpcError(
    'start_phase',
    { p_game_id: fakeId, p_status: 'question', p_index: 0, p_round: 1 },
    /forbidden/,
  )
  await expectRpcError('apply_results', { p_game_id: fakeId, p_results: [] }, /forbidden/)
  await expectRpcError(
    'submit_answer',
    { p_game_id: fakeId, p_question_index: 0, p_round: 1, p_payload: {} },
    /not_in_game/,
  )
  await expectRpcError('join_game', { p_pin: '000000', p_nickname: 'Test' }, /game_not_found/)

  // Bild-Upload (Etappe 7 Teil D): SuS dürfen nichts hochladen und sehen keinen Speicherverbrauch
  const images = await client.rpc('can_upload_images')
  report(
    !images.error && images.data === false,
    'SuS dürfen keine Bilder hochladen',
    images.error?.message,
  )
  const { data: session } = await client.auth.getSession()
  const upload = await client.storage
    .from('quiz-images')
    .upload(`${session.session?.user.id}/rls-check.webp`, new Blob(['x'], { type: 'image/webp' }))
  report(
    Boolean(upload.error),
    'quiz-images nicht beschreibbar',
    upload.error?.message ?? 'Hochladen gelang!',
  )
  const used = await client.rpc('storage_used_bytes')
  report(
    !used.error && used.data === null,
    'Speicherverbrauch für SuS nicht sichtbar',
    used.error?.message,
  )

  // Krümel (Hausaufgaben): ohne Karte nichts lesbar, Prüf-RPCs nur für die Edge Function
  const me = await client.rpc('kruemel_me')
  report(!me.error && me.data === null, 'Krümel: ohne Karte nicht angemeldet', me.error?.message)
  const redeem = await client.rpc('kruemel_redeem_card', { p_code: 'AAAA-AAAA' })
  report(
    !redeem.error && redeem.data?.ok === false,
    'Krümel: falscher Karten-Code abgelehnt',
    redeem.error?.message,
  )
  await expectRpcError(
    'kruemel_save_draft',
    { p_assignment_id: fakeId, p_question_index: 0, p_payload: {} },
    /not_signed_in/,
  )
  await expectRpcError(
    'kruemel_attempt_context',
    { p_user_id: fakeId, p_assignment_id: fakeId, p_question_index: 0 },
    /permission denied/,
  )
  await expectRpcError(
    'kruemel_record_attempt',
    {
      p_user_id: fakeId,
      p_assignment_id: fakeId,
      p_question_index: 0,
      p_payload: {},
      p_correctness: 1,
      p_feedback: null,
      p_reveal: null,
    },
    /permission denied/,
  )
  await expectRpcError('kruemel_sync_students', { p_course_list_id: fakeId }, /forbidden/)
  const check = await client.functions.invoke('kruemel-check', {
    body: { assignmentId: fakeId, questionIndex: 0, payload: { value: true } },
  })
  const status = check.response?.status
  report(
    status === 401,
    'Edge Function kruemel-check: ohne Karte abgelehnt',
    status === 404 ? 'Funktion nicht gefunden – deployt?' : `Status ${status ?? '–'}`,
  )

  await client.auth.signOut()
}

console.log(failed === 0 ? '\n✓ RLS-Prüfung bestanden' : `\n✗ ${failed} Prüfung(en) fehlgeschlagen`)
process.exit(failed === 0 ? 0 : 1)
