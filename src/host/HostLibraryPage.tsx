import { useNotice } from '../ui/useNotice'
import {
  DndContext,
  DragOverlay,
  pointerWithin,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import page from '../app/Page.module.css'
import {
  canCreateIn,
  canMoveFolder,
  childFolders,
  countQuizzes,
  folderPath,
  indexFolders,
  pathLabel,
  type Folder,
} from '../core/folders'
import { toQuizFile } from '../core/quizSchema'
import type { QuizSummary } from '../lib/quizzes'
import { useTapOrDragSensors } from '../questions/shared/dragSensors'
import {
  Button,
  Card,
  Input,
  Loading,
  Menu,
  type MenuItem,
  Segmented,
  Toast,
  useConfirm,
} from '../ui'
import { createQuestion } from './editor/editorState'
import { besideCursor } from './library/besideCursor'
import { downloadFile, slugify } from './library/download'
import { MoveDialog, NameDialog, type MoveItem } from './library/FolderDialogs'
import { FolderIcon } from './library/FolderIcon'
import { filterQuizzes } from './library/filterQuizzes'
import { ImageStorage } from './library/ImageStorage'
import { NewQuizDialog, type NewQuizStep } from './library/NewQuizDialog'
import { useQuizImport } from './library/useQuizImport'
import { defaultLibraryApi, type LibraryApi } from './library/libraryApi'
import { Crumb, DraggableQuiz, FolderTile, type DropData } from './library/LibraryDnd'
import { FOLDER_PARAM } from './library/libraryPath'
import { RunningGames } from './library/RunningGames'
import folderStyles from './library/Folders.module.css'
import styles from './library/Library.module.css'

const dateFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' })
const ROOT_LABEL = 'Bibliothek'

type Dialog =
  | { kind: 'newFolder' }
  | { kind: 'newQuiz'; step?: NewQuizStep }
  | { kind: 'rename'; folder: Folder }
  | { kind: 'move'; item: MoveItem }
  | null

const nameOf = (data: unknown) => (data as MoveItem | undefined)?.name ?? ''
const dropTarget = (data: unknown) => (data as DropData | undefined)?.folderId ?? null

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

type View = 'grid' | 'list'
const VIEW_KEY = 'quizel.library.view'

function savedView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid'
  } catch {
    return 'grid'
  }
}

type Props = {
  api?: LibraryApi
  /** laufende Spiele und Bilder-Speicher anzeigen (in Tests aus) */
  extras?: boolean
}

/** Quiz-Bibliothek der Lehrkraft (#/host, Ordner über ?ordner=…). */
export function HostLibraryPage({ api = defaultLibraryApi, extras = true }: Props) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [quizzes, setQuizzes] = useState<QuizSummary[] | null>(null)
  const [folders, setFolders] = useState<Folder[]>([])
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useNotice()
  const { confirm, dialog: confirmDialog } = useConfirm()
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [dragging, setDragging] = useState<MoveItem | null>(null)
  const [view, setViewState] = useState<View>(savedView)
  const sensors = useTapOrDragSensors()
  const [fileOver, setFileOver] = useState(false)

  const index = useMemo(() => indexFolders(folders), [folders])
  const requested = params.get(FOLDER_PARAM)
  // unbekannter Ordner (gelöscht, alter Link) → oberste Ebene
  const folderId = requested && index.byId.has(requested) ? requested : null
  const current = folderId ? index.byId.get(folderId)! : null
  const path = folderPath(index, folderId)

  const load = useCallback(async () => {
    try {
      const [q, f] = await Promise.all([api.listQuizzes(), api.listFolders()])
      setQuizzes(q)
      setFolders(f)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Die Bibliothek konnte nicht geladen werden.')
    }
  }, [api])

  // Import über das Auswahlfenster (→ Editor) oder durch Ablegen auf der Bibliothek (→ bleibt hier)
  const quizImport = useQuizImport(
    (quiz) => api.createQuiz(quiz, folderId),
    (id) => {
      if (dialog?.kind === 'newQuiz') {
        navigate(`/host/quiz/${id}`)
        return
      }
      setNotice(
        current ? `Das Quiz wurde in „${current.name}“ importiert.` : 'Das Quiz wurde importiert.',
      )
      setQuery('')
      void load()
    },
  )

  useEffect(() => {
    let active = true
    Promise.all([api.listQuizzes(), api.listFolders()]).then(
      ([q, f]) => {
        if (!active) return
        setQuizzes(q)
        setFolders(f)
      },
      (e: unknown) =>
        active &&
        setError(e instanceof Error ? e.message : 'Die Bibliothek konnte nicht geladen werden.'),
    )
    return () => {
      active = false
    }
  }, [api])

  function setView(v: View) {
    setViewState(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {
      // Speicher nicht verfügbar (privater Modus) – Ansicht gilt nur für diesen Besuch
    }
  }

  function open(id: string | null) {
    setQuery('')
    setNotice(null)
    setParams(id ? { [FOLDER_PARAM]: id } : {})
    // neuer Ordner beginnt oben (wie eine neue Seite)
    document.documentElement.scrollTop = 0
  }

  /** Aktion mit Fehleranzeige und anschließendem Neuladen */
  async function run(id: string, action: () => Promise<void>, done?: string) {
    setBusyId(id)
    setNotice(null)
    try {
      await action()
      if (done) setNotice(done)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusyId(null)
      await load()
    }
  }

  const placeName = (id: string | null) => (id ? index.byId.get(id)?.name : ROOT_LABEL)

  async function move(item: MoveItem, target: string | null) {
    if (item.kind === 'quiz') {
      if (item.folderId === target) return
      // sofort anzeigen, dann speichern
      setQuizzes(
        (list) => list?.map((q) => (q.id === item.id ? { ...q, folderId: target } : q)) ?? null,
      )
      await run(
        item.id,
        () => api.moveQuiz(item.id, target),
        `„${item.name}“ liegt jetzt in „${placeName(target)}“.`,
      )
    } else {
      const check = canMoveFolder(index, item.id, target)
      if (!check.ok) {
        if (item.folderId !== target) setError(check.reason)
        return
      }
      setFolders((list) => list.map((f) => (f.id === item.id ? { ...f, parentId: target } : f)))
      await run(
        item.id,
        () => api.moveFolder(item.id, target),
        `Ordner „${item.name}“ liegt jetzt in „${placeName(target)}“.`,
      )
    }
  }

  function onDragStart(e: DragStartEvent) {
    setDragging((e.active.data.current as MoveItem | undefined) ?? null)
  }

  function onDragEnd(e: DragEndEvent) {
    setDragging(null)
    const item = e.active.data.current as MoveItem | undefined
    const target = e.over?.data.current as DropData | undefined
    if (!item || !target) return
    if (item.kind === 'folder' && target.folderId === item.id) return
    void move(item, target.folderId)
  }

  async function onExport(id: string) {
    setBusyId(id)
    try {
      const quiz = await api.getQuiz(id)
      downloadFile(`${slugify(quiz.title)}.quizel.json`, JSON.stringify(toQuizFile(quiz), null, 2))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export fehlgeschlagen.')
    } finally {
      setBusyId(null)
    }
  }

  async function onCreate() {
    setBusyId('new')
    try {
      const id = await api.createQuiz(
        { title: 'Neues Quiz', tags: [], settings: {}, questions: [createQuestion('mc', [])] },
        folderId,
      )
      navigate(`/host/quiz/${id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das Quiz konnte nicht angelegt werden.')
      setBusyId(null)
    }
  }

  function onDuplicate(q: QuizSummary) {
    void run(
      q.id,
      async () => {
        const draft = await api.getQuizDraft(q.id)
        await api.createQuiz(
          {
            title: `${draft.title} (Kopie)`.slice(0, 200),
            description: draft.description || undefined,
            tags: draft.tags,
            settings: draft.settings,
            questions: draft.questions,
          },
          q.folderId,
        )
      },
      `„${q.title}“ wurde dupliziert.`,
    )
  }

  async function onDelete(q: QuizSummary) {
    const ok = await confirm({
      title: `„${q.title}“ löschen?`,
      message: 'Das lässt sich nicht rückgängig machen.',
      confirmLabel: 'Löschen',
      danger: true,
    })
    if (!ok) return
    void run(q.id, () => api.deleteQuiz(q.id), `„${q.title}“ wurde gelöscht.`)
  }

  const counts = useMemo(() => countQuizzes(index, quizzes ?? []), [index, quizzes])

  function folderMeta(f: Folder) {
    const subs = childFolders(index, f.id).length
    const total = counts.get(f.id)?.total ?? 0
    const parts = [plural(total, 'Quiz', 'Quizze')]
    if (subs) parts.push(plural(subs, 'Ordner', 'Ordner'))
    return parts.join(' · ')
  }

  async function onDeleteFolder(f: Folder) {
    const subs = childFolders(index, f.id).length
    const direct = counts.get(f.id)?.direct ?? 0
    const parent = placeName(f.parentId)
    const content = [
      direct ? plural(direct, 'Quiz', 'Quizze') : '',
      subs ? plural(subs, 'Unterordner', 'Unterordner') : '',
    ]
      .filter(Boolean)
      .join(' und ')
    const ok = await confirm({
      title: content ? `Ordner „${f.name}“ löschen?` : `Leeren Ordner „${f.name}“ löschen?`,
      message: content
        ? `${content} darin ${direct + subs === 1 ? 'wandert' : 'wandern'} nach „${parent}“ – es geht nichts verloren.`
        : undefined,
      confirmLabel: 'Löschen',
      danger: true,
    })
    if (!ok) return
    void run(
      f.id,
      async () => {
        await api.deleteFolder(f.id)
        if (folderId === f.id) open(f.parentId)
      },
      `Ordner „${f.name}“ wurde gelöscht.`,
    )
  }

  const searching = query.trim() !== ''
  const visibleQuizzes = quizzes
    ? searching
      ? filterQuizzes(quizzes, query)
      : quizzes.filter((q) => q.folderId === folderId)
    : []
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const visibleFolders = searching
    ? folders
        .filter((f) => words.every((w) => f.name.toLowerCase().includes(w)))
        .sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }))
    : childFolders(index, folderId)

  const asItem = (f: Folder): MoveItem => ({
    kind: 'folder',
    id: f.id,
    name: f.name,
    folderId: f.parentId,
  })
  const quizItem = (q: QuizSummary): MoveItem => ({
    kind: 'quiz',
    id: q.id,
    name: q.title,
    folderId: q.folderId,
  })

  const canCreate = canCreateIn(index, folderId)
  const moreItems: MenuItem[] = [
    {
      label: canCreate ? '+ Neuer Ordner' : '+ Neuer Ordner (höchstens 5 Ebenen)',
      disabled: !canCreate,
      onSelect: () => setDialog({ kind: 'newFolder' }),
    },
    ...(current
      ? [
          {
            label: 'Ordner umbenennen',
            separated: true,
            onSelect: () => setDialog({ kind: 'rename', folder: current }),
          },
          {
            label: 'Ordner verschieben …',
            onSelect: () => setDialog({ kind: 'move', item: asItem(current) }),
          },
          {
            label: 'Ordner löschen',
            tone: 'danger' as const,
            disabled: busyId === current.id,
            onSelect: () => onDeleteFolder(current),
          },
        ]
      : []),
  ]

  const tagList = (q: QuizSummary) =>
    q.tags.length > 0 && (
      <div className={styles.tags}>
        {q.tags.map((t) => (
          <button
            key={t}
            type="button"
            className={styles.tag}
            title={`Nach „${t}“ suchen`}
            onClick={() => setQuery(t)}
          >
            {t}
          </button>
        ))}
      </div>
    )

  const mainActions = (q: QuizSummary) => (
    <>
      <Button
        size="sm"
        disabled={q.questionCount === 0}
        onClick={() => navigate(`/host/quiz/${q.id}/start`)}
      >
        Spiel starten
      </Button>
      <Button
        tone="paper"
        size="sm"
        disabled={q.questionCount === 0}
        onClick={() => navigate(`/host/quiz/${q.id}/hausaufgabe`)}
      >
        Als Hausaufgabe
      </Button>
      <Button tone="paper" size="sm" onClick={() => navigate(`/host/quiz/${q.id}`)}>
        Bearbeiten
      </Button>
    </>
  )

  const quizMenu = (q: QuizSummary) => (
    <Menu
      size="sm"
      label="⋯"
      ariaLabel={`Weitere Aktionen für „${q.title}“`}
      buttonClassName={styles.dots}
      disabled={busyId === q.id}
      items={[
        { label: 'Verschieben …', onSelect: () => setDialog({ kind: 'move', item: quizItem(q) }) },
        { label: 'Duplizieren', onSelect: () => onDuplicate(q) },
        { label: 'Exportieren', onSelect: () => void onExport(q.id) },
        { label: 'Löschen', tone: 'danger', separated: true, onSelect: () => onDelete(q) },
      ]}
    />
  )

  // Quizel-Datei von außen auf die Bibliothek ziehen (nicht beim Verschieben innerhalb)
  const hasFile = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files')
  async function onDropFile(e: DragEvent) {
    if (!hasFile(e)) return
    e.preventDefault()
    setFileOver(false)
    const file = e.dataTransfer.files[0]
    if (!file || dialog) return
    const id = await quizImport.importText(await file.text())
    if (!id) setDialog({ kind: 'newQuiz', step: 'file' })
  }

  return (
    <div
      className={page.wide}
      onDragOver={(e) => {
        if (!hasFile(e) || dialog) return
        e.preventDefault()
        setFileOver(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) {
          setFileOver(false)
        }
      }}
      onDrop={(e) => void onDropFile(e)}
    >
      {fileOver && (
        <div className={styles.fileDrop} aria-hidden="true">
          <span>Zum Importieren loslassen</span>
          <small>{current ? `Das Quiz kommt in „${current.name}“.` : 'Quizel-Datei (.json)'}</small>
        </div>
      )}
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              'Zum Verschieben eines Quiz oder Ordners den Button „Verschieben …“ verwenden.',
          },
          announcements: {
            onDragStart: ({ active }) => `„${nameOf(active.data.current)}“ wird gezogen.`,
            onDragOver: ({ active, over }) =>
              over
                ? `„${nameOf(active.data.current)}“ über „${placeName(dropTarget(over.data.current))}“.`
                : `„${nameOf(active.data.current)}“ ist über keinem Ordner.`,
            onDragEnd: ({ active, over }) =>
              over
                ? `„${nameOf(active.data.current)}“ wurde auf „${placeName(dropTarget(over.data.current))}“ abgelegt.`
                : `„${nameOf(active.data.current)}“ wurde nicht verschoben.`,
            onDragCancel: ({ active }) =>
              `Verschieben von „${nameOf(active.data.current)}“ abgebrochen.`,
          },
        }}
      >
        <div className={folderStyles.head}>
          {current && (
            <nav aria-label="Ordnerpfad" className={folderStyles.crumbs}>
              <Crumb
                folderId={null}
                label={ROOT_LABEL}
                current={!current}
                onOpen={() => open(null)}
              />
              {path.map((f) => (
                <span key={f.id} className={folderStyles.crumbItem}>
                  <span aria-hidden="true" className={folderStyles.sep}>
                    ›
                  </span>
                  <Crumb
                    folderId={f.id}
                    label={f.name}
                    current={f.id === folderId}
                    onOpen={() => open(f.id)}
                  />
                </span>
              ))}
            </nav>
          )}
          <div className={styles.toolbar}>
            <h1 className={folderStyles.title}>
              {current && <FolderIcon size={40} open />}
              {current ? current.name : 'Quiz-Bibliothek'}
            </h1>
            <div className={styles.toolbarActions}>
              <Button
                disabled={busyId === 'new'}
                onClick={() => {
                  quizImport.reset()
                  setDialog({ kind: 'newQuiz' })
                }}
              >
                + Neues Quiz
              </Button>
              <Menu
                label={
                  <>
                    Mehr <span aria-hidden="true">▾</span>
                  </>
                }
                ariaLabel="Mehr"
                items={moreItems}
              />
            </div>
          </div>
          <div className={styles.searchRow}>
            <div className={styles.search}>
              <Input
                label="Suchen (in allen Ordnern)"
                type="search"
                placeholder="Titel, Tag oder Ordner, z. B. EF"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <Segmented
              label="Ansicht"
              compact
              value={view}
              options={[
                {
                  value: 'grid',
                  label: (
                    <>
                      <span aria-hidden="true">▦</span> Kacheln
                    </>
                  ),
                },
                {
                  value: 'list',
                  label: (
                    <>
                      <span aria-hidden="true">☰</span> Liste
                    </>
                  ),
                },
              ]}
              onChange={setView}
            />
          </div>
        </div>

        {extras && !current && <RunningGames />}

        {error && (
          <div role="alert" className={styles.errors}>
            {error}
          </div>
        )}
        <Toast>{notice}</Toast>

        {visibleFolders.length > 0 && (
          <section aria-label="Ordner">
            <ul className={folderStyles.tiles}>
              {visibleFolders.map((f) => (
                <li key={f.id}>
                  <FolderTile
                    item={asItem(f)}
                    meta={folderMeta(f)}
                    path={searching ? pathLabel(index, f.parentId) || ROOT_LABEL : undefined}
                    onOpen={() => open(f.id)}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}

        {quizzes === null && !error && (
          <Loading label="Lade Quizze …" shape={view === 'list' ? 'rows' : 'tiles'} />
        )}
        {quizzes !== null && !searching && visibleQuizzes.length === 0 && (
          <p className={page.muted}>
            {current
              ? 'In diesem Ordner liegt noch kein Quiz. Lege eines an, importiere eines oder ziehe Quizze auf den Ordner.'
              : quizzes.length === 0
                ? 'Noch keine Quizze. Lege mit „+ Neues Quiz“ eines an, importiere eine Datei oder lass eine KI eines erstellen.'
                : 'Hier liegen keine Quizze – sie sind in den Ordnern oben.'}
          </p>
        )}
        {searching && visibleQuizzes.length === 0 && visibleFolders.length === 0 && (
          <p className={page.muted}>Nichts passt zu „{query}“.</p>
        )}

        {quizzes !== null && (
          <ul className={`${view === 'list' ? styles.rows : styles.list} fade-in`}>
            {visibleQuizzes.map((q) => (
              <li key={q.id}>
                <DraggableQuiz item={quizItem(q)}>
                  {view === 'list' ? (
                    <div className={styles.row}>
                      <div className={styles.rowText}>
                        <h3>{q.title}</h3>
                        <p className={styles.meta}>
                          {searching && (
                            <>
                              <FolderIcon size={14} /> {pathLabel(index, q.folderId) || ROOT_LABEL}{' '}
                              ·{' '}
                            </>
                          )}
                          {plural(q.questionCount, 'Frage', 'Fragen')} ·{' '}
                          {dateFormat.format(new Date(q.updatedAt))}
                        </p>
                      </div>
                      {tagList(q)}
                      <div className={styles.rowActions}>
                        {mainActions(q)}
                        {quizMenu(q)}
                      </div>
                    </div>
                  ) : (
                    <Card className={styles.quiz}>
                      <div className={styles.quizHead}>
                        <h3>{q.title}</h3>
                        {quizMenu(q)}
                      </div>
                      {searching && (
                        <p className={styles.meta}>
                          <FolderIcon size={14} /> {pathLabel(index, q.folderId) || ROOT_LABEL}
                        </p>
                      )}
                      {q.description && <p className={styles.description}>{q.description}</p>}
                      <p className={styles.meta}>
                        {plural(q.questionCount, 'Frage', 'Fragen')} · geändert am{' '}
                        {dateFormat.format(new Date(q.updatedAt))}
                      </p>
                      {tagList(q)}
                      <div className={styles.cardActions}>{mainActions(q)}</div>
                    </Card>
                  )}
                </DraggableQuiz>
              </li>
            ))}
          </ul>
        )}

        <DragOverlay dropAnimation={null} modifiers={[besideCursor]}>
          {dragging && (
            <span className={folderStyles.dragBadge}>
              {dragging.kind === 'folder' && <FolderIcon size={18} />}
              {dragging.name}
            </span>
          )}
        </DragOverlay>
      </DndContext>

      {extras && <ImageStorage />}
      <p className={page.muted}>
        Tipp: Quizze und Ordner lassen sich auf einen Ordner oder ein Stück des Pfads oben ziehen
        (am Handy: kurz halten und ziehen). Eine Quizel-Datei kannst du einfach hierher ziehen.
      </p>

      {dialog?.kind === 'newQuiz' && (
        <NewQuizDialog
          quizImport={quizImport}
          folderName={current?.name}
          initialStep={dialog.step}
          busyBlank={busyId === 'new'}
          onBlank={() => void onCreate()}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'newFolder' && (
        <NameDialog
          title={current ? `Neuer Ordner in „${current.name}“` : 'Neuer Ordner'}
          index={index}
          parentId={folderId}
          submitLabel="Anlegen"
          onClose={() => setDialog(null)}
          onSubmit={async (name) => {
            await api.createFolder(name, folderId)
            setDialog(null)
            setNotice(`Ordner „${name}“ wurde angelegt.`)
            await load()
          }}
        />
      )}
      {dialog?.kind === 'rename' && (
        <NameDialog
          title="Ordner umbenennen"
          index={index}
          parentId={dialog.folder.parentId}
          ownId={dialog.folder.id}
          initial={dialog.folder.name}
          submitLabel="Umbenennen"
          onClose={() => setDialog(null)}
          onSubmit={async (name) => {
            await api.renameFolder(dialog.folder.id, name)
            setDialog(null)
            await load()
          }}
        />
      )}
      {dialog?.kind === 'move' && (
        <MoveDialog
          item={dialog.item}
          index={index}
          onClose={() => setDialog(null)}
          onMove={async (target) => {
            setDialog(null)
            await move(dialog.item, target)
          }}
        />
      )}
      {confirmDialog}
    </div>
  )
}
