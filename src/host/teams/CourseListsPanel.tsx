import { useCallback, useEffect, useState } from 'react'
import page from '../../app/Page.module.css'
import { courseCodes, parseMembers, validateCourseList, type CourseList } from '../../core/courses'
import { deleteCourseList, listCourseLists, saveCourseList } from '../../lib/courseLists'
import { Button, Card, Input, TextArea } from '../../ui'
import styles from './Teams.module.css'

type Draft = { id?: string; name: string; text: string }

const toDraft = (c: CourseList): Draft => ({ id: c.id, name: c.name, text: c.members.join('\n') })

/** Kurslisten verwalten: Namen bzw. Kürzel eines Kurses für das Einzelspiel. */
export function CourseListsPanel() {
  const [courses, setCourses] = useState<CourseList[] | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [draftKey, setDraftKey] = useState(0)
  const [errors, setErrors] = useState<string[]>([])
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setCourses(await listCourseLists())
    } catch (e) {
      setErrors([e instanceof Error ? e.message : String(e)])
    }
  }, [])

  useEffect(() => {
    let active = true
    listCourseLists().then(
      (list) => active && setCourses(list),
      (e: unknown) => active && setErrors([e instanceof Error ? e.message : String(e)]),
    )
    return () => {
      active = false
    }
  }, [])

  function open(next: Draft) {
    setDraft(next)
    setDraftKey((k) => k + 1)
    setErrors([])
    setNotice(null)
  }

  async function save() {
    if (!draft) return
    const members = parseMembers(draft.text)
    const problems = validateCourseList(draft.name, members)
    setErrors(problems)
    setNotice(null)
    if (problems.length > 0) return
    setBusy(true)
    try {
      const saved = await saveCourseList({ id: draft.id, name: draft.name, members })
      setDraft(toDraft(saved))
      setNotice(`„${saved.name}“ wurde gespeichert.`)
      await load()
    } catch (e) {
      setErrors([e instanceof Error ? e.message : 'Speichern fehlgeschlagen.'])
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!draft?.id) return
    if (!window.confirm(`„${draft.name}“ wirklich löschen?`)) return
    setBusy(true)
    try {
      await deleteCourseList(draft.id)
      setNotice(`„${draft.name}“ wurde gelöscht.`)
      setDraft(null)
      await load()
    } catch (e) {
      setErrors([e instanceof Error ? e.message : 'Löschen fehlgeschlagen.'])
    } finally {
      setBusy(false)
    }
  }

  const count = draft ? parseMembers(draft.text).length : 0

  return (
    <>
      <p className={page.muted}>
        Namen eines Kurses für Einzelspiele: Beim Beitreten wählen die SuS ihren Namen aus der
        Liste. Am besten Kürzel oder Vorname mit Initiale (z. B. „Lena M.“) statt vollständiger
        Namen.
      </p>

      {notice && (
        <div role="status" className={styles.status}>
          {notice}
        </div>
      )}

      <div className={styles.layout}>
        <div className={page.stack}>
          <Button onClick={() => open({ name: '', text: '' })} disabled={busy}>
            + Neue Kursliste
          </Button>
          {courses === null && errors.length === 0 && <p className={page.muted}>Lade …</p>}
          {courses?.length === 0 && <p className={page.muted}>Noch keine Kurslisten.</p>}
          <ul className={styles.presetList}>
            {courses?.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className={styles.presetButton}
                  aria-current={draft?.id === c.id}
                  onClick={() => open(toDraft(c))}
                >
                  <strong>{c.name}</strong>
                  <span className={styles.presetMeta}>{courseCodes(c.members).length} Namen</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        {draft ? (
          <Card className={page.stack} key={draftKey}>
            <h2>{draft.id ? 'Kursliste bearbeiten' : 'Neue Kursliste'}</h2>
            <Input
              label="Name der Liste"
              placeholder="z. B. EF Mathe"
              maxLength={100}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
            <TextArea
              label={`Namen (${count})`}
              hint="Ein Name pro Zeile, höchstens 20 Zeichen. Jeder Name darf nur einmal vorkommen."
              rows={12}
              value={draft.text}
              placeholder={'Lena M.\nTom K.\nAli B.'}
              onChange={(e) => setDraft({ ...draft, text: e.target.value })}
            />
            {errors.length > 0 && (
              <ul role="alert" className={styles.errors}>
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
            <div className={styles.actions}>
              <Button onClick={() => void save()} disabled={busy}>
                {busy ? 'Speichere …' : 'Speichern'}
              </Button>
              <Button tone="paper" onClick={() => setDraft(null)} disabled={busy}>
                Schließen
              </Button>
              {draft.id && (
                <Button tone="red-soft" onClick={() => void remove()} disabled={busy}>
                  Löschen
                </Button>
              )}
            </div>
          </Card>
        ) : (
          errors.length > 0 && (
            <ul role="alert" className={styles.errors}>
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )
        )}
      </div>
    </>
  )
}
