import { useNotice } from '../../ui/useNotice'
import { useCallback, useEffect, useState } from 'react'
import page from '../../app/Page.module.css'
import { courseCodes, parseMembers, validateCourseList, type CourseList } from '../../core/courses'
import { deleteCourseList, listCourseLists, saveCourseList } from '../../lib/courseLists'
import { countStudents } from '../../lib/kruemel'
import { KruemelCards } from '../kruemel/KruemelCards'
import { Button, Card, Input, Loading, Menu, TextArea, Toast, useConfirm } from '../../ui'
import styles from './Teams.module.css'

type Draft = { id?: string; name: string; text: string }

const toDraft = (c: CourseList): Draft => ({ id: c.id, name: c.name, text: c.members.join('\n') })

/** Kurslisten verwalten: Namen bzw. Kürzel eines Kurses für Einzel- und Teamspiele. */
export function CourseListsPanel() {
  const { confirm, dialog } = useConfirm()
  const [courses, setCourses] = useState<CourseList[] | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [draftKey, setDraftKey] = useState(0)
  const [errors, setErrors] = useState<string[]>([])
  const [notice, setNotice] = useNotice()
  const [busy, setBusy] = useState(false)
  // Anzahl Lernkrümel-Karten der geöffneten Liste (null = unbekannt)
  const [cards, setCards] = useState<number | null>(null)
  const draftId = draft?.id
  // nach dem Speichern Karten neu abgleichen
  const [savedVersion, setSavedVersion] = useState(0)

  useEffect(() => {
    if (!draftId) return
    let active = true
    countStudents(draftId).then(
      (n) => active && setCards(n),
      () => active && setCards(0),
    )
    return () => {
      active = false
    }
  }, [draftId])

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
    if (next.id !== draft?.id) setCards(null)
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
      setSavedVersion((n) => n + 1)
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
    const ok = await confirm({
      title: `„${draft.name}“ löschen?`,
      message: cards
        ? 'Das löscht auch alle Lernkrümel-Karten und Hausaufgaben-Ergebnisse dieses Kurses. Das lässt sich nicht rückgängig machen.'
        : 'Das lässt sich nicht rückgängig machen.',
      confirmLabel: 'Löschen',
      danger: true,
    })
    if (!ok) return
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
        Namen eines Kurses für Einzel- und Teamspiele: Beim Beitreten wählen die SuS ihren Namen aus
        der Liste. Am besten Kürzel oder Vorname mit Initiale (z. B. „Albert E.“) statt
        vollständiger Namen.
      </p>

      <Toast>{notice}</Toast>

      <div className={styles.layout}>
        <div className={page.stack}>
          <Button onClick={() => open({ name: '', text: '' })} disabled={busy}>
            + Neue Kursliste
          </Button>
          {courses === null && errors.length === 0 && <Loading shape="rows" count={3} />}
          {courses?.length === 0 && <p className={page.muted}>Noch keine Kurslisten.</p>}
          {courses !== null && (
            <ul className={`${styles.presetList} fade-in`}>
              {courses.map((c) => (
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
          )}
        </div>

        {draft ? (
          <div className={page.stack}>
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
                placeholder={'Albert E.\nCarl G.\nAlan T.'}
                onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              />
              {cards ? (
                <p className={page.muted}>
                  Für diesen Kurs gibt es Lernkrümel-Karten: Ein geänderter Name gilt als neues Kind
                  mit neuer Karte. Entfernte Namen behalten ihre Ergebnisse, können sich aber nicht
                  mehr anmelden.
                </p>
              ) : null}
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
                  <Menu
                    label="⋯"
                    ariaLabel="Weitere Aktionen"
                    items={[
                      {
                        label: 'Löschen',
                        tone: 'danger',
                        disabled: busy,
                        onSelect: () => void remove(),
                      },
                    ]}
                  />
                )}
              </div>
            </Card>
            {draft.id && cards !== null && (
              <KruemelCards
                key={`${draft.id}-${savedVersion}`}
                courseListId={draft.id}
                hasCards={cards > 0}
              />
            )}
          </div>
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
      {dialog}
    </>
  )
}
