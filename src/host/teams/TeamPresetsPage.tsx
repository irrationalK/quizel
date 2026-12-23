import { useNotice } from '../../ui/useNotice'
import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import page from '../../app/Page.module.css'
import {
  presetCodes,
  resizeTeams,
  validatePresetName,
  validateTeams,
  type TeamPreset,
  type TeamSpec,
} from '../../core/teams'
import { deleteTeamPreset, listTeamPresets, saveTeamPreset } from '../../lib/teamPresets'
import { Animal, Button, Card, Input, Loading, Menu, Segmented, Toast, useConfirm } from '../../ui'
import { CourseListsPanel } from './CourseListsPanel'
import { TeamListEditor } from './TeamListEditor'
import styles from './Teams.module.css'

type Draft = { id?: string; name: string; teams: TeamSpec[] }

const emptyDraft = (): Draft => ({ name: '', teams: resizeTeams([], 4) })

type Kind = 'kurs' | 'team'

/** Kurs- und Team-Listen verwalten (#/host/teams, ?art=team für Team-Listen). */
export function TeamPresetsPage() {
  const [params, setParams] = useSearchParams()
  const kind: Kind = params.get('art') === 'team' ? 'team' : 'kurs'
  return (
    <div className={page.wide}>
      <h1>Kurs- und Team-Listen</h1>
      <Segmented
        label="Art der Liste"
        value={kind}
        options={[
          { value: 'kurs', label: 'Kurslisten' },
          { value: 'team', label: 'Team-Listen (Teamspiel)' },
        ]}
        onChange={(next) => setParams(next === 'team' ? { art: 'team' } : {}, { replace: true })}
      />
      {kind === 'team' ? <TeamPresetsPanel /> : <CourseListsPanel />}
    </div>
  )
}

/** Team-Listen: Teams mit Kürzeln, wiederverwendbar pro Kurs. */
export function TeamPresetsPanel() {
  const { confirm, dialog } = useConfirm()
  const [presets, setPresets] = useState<TeamPreset[] | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  // erzwingt neue Eingabefelder beim Wechsel der Liste
  const [draftKey, setDraftKey] = useState(0)
  const [errors, setErrors] = useState<string[]>([])
  const [notice, setNotice] = useNotice()
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setPresets(await listTeamPresets())
    } catch (e) {
      setErrors([e instanceof Error ? e.message : String(e)])
    }
  }, [])

  useEffect(() => {
    let active = true
    listTeamPresets().then(
      (list) => active && setPresets(list),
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
    const problems = [validatePresetName(draft.name), ...validateTeams(draft.teams, true)].filter(
      (p): p is string => Boolean(p),
    )
    setErrors(problems)
    setNotice(null)
    if (problems.length > 0) return
    setBusy(true)
    try {
      const saved = await saveTeamPreset(draft)
      setDraft({ id: saved.id, name: saved.name, teams: saved.teams })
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
      message: 'Das lässt sich nicht rückgängig machen.',
      confirmLabel: 'Löschen',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await deleteTeamPreset(draft.id)
      setNotice(`„${draft.name}“ wurde gelöscht.`)
      setDraft(null)
      await load()
    } catch (e) {
      setErrors([e instanceof Error ? e.message : 'Löschen fehlgeschlagen.'])
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <p className={page.muted}>
        Feste Teams für einen Kurs: Beim Beitreten wählen die SuS ihr Kürzel und landen automatisch
        im richtigen Team. Bitte nur Kürzel eintragen, keine vollständigen Namen.
      </p>

      <Toast>{notice}</Toast>

      <div className={styles.layout}>
        <div className={page.stack}>
          <Button onClick={() => open(emptyDraft())} disabled={busy}>
            + Neue Team-Liste
          </Button>
          {presets === null && errors.length === 0 && <Loading shape="rows" count={3} />}
          {presets?.length === 0 && <p className={page.muted}>Noch keine Team-Listen.</p>}
          {presets !== null && (
            <ul className={`${styles.presetList} fade-in`}>
              {presets.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className={styles.presetButton}
                    aria-current={draft?.id === p.id}
                    onClick={() => open({ id: p.id, name: p.name, teams: p.teams })}
                  >
                    <strong>{p.name}</strong>
                    <span className={styles.presetAnimals} aria-hidden="true">
                      {p.teams.map((t, i) => (
                        <Animal key={i} kind={t.icon} color={`var(--${t.color})`} size={24} />
                      ))}
                    </span>
                    <span className={styles.presetMeta}>
                      {p.teams.length} Teams · {presetCodes(p.teams).length} Kürzel
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {draft ? (
          <Card className={page.stack} key={draftKey}>
            <h2>{draft.id ? 'Team-Liste bearbeiten' : 'Neue Team-Liste'}</h2>
            <Input
              label="Name der Liste"
              placeholder="z. B. EF Mathe – Häuser"
              maxLength={100}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
            <p className={page.muted}>
              Kürzel durch Komma oder Zeilenumbruch trennen. Jedes Kürzel darf nur einmal vorkommen.
            </p>
            <TeamListEditor
              teams={draft.teams}
              withMembers
              disabled={busy}
              onChange={(teams) => setDraft({ ...draft, teams })}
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
