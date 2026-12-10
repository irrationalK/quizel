/**
 * Ordner der Quiz-Bibliothek – reine Funktionen (Pfad, Baum, erlaubte Ziele beim Verschieben).
 * Die Datenbank prüft dieselben Regeln noch einmal (Migration quiz_folders).
 */

export type Folder = { id: string; parentId: string | null; name: string }

/** höchstens so viele Ebenen (wie in der Datenbank) */
export const MAX_FOLDER_DEPTH = 5
export const MAX_FOLDER_NAME = 80

export type FolderIndex = {
  byId: Map<string, Folder>
  children: Map<string | null, Folder[]>
}

const byName = (a: Folder, b: Folder) =>
  a.name.localeCompare(b.name, 'de', { numeric: true, sensitivity: 'base' })

export function indexFolders(folders: readonly Folder[]): FolderIndex {
  const byId = new Map(folders.map((f) => [f.id, f]))
  const children = new Map<string | null, Folder[]>()
  for (const f of folders) {
    // unbekannter Elternordner (z. B. gerade gelöscht) → oberste Ebene
    const parent = f.parentId && byId.has(f.parentId) ? f.parentId : null
    const list = children.get(parent) ?? []
    list.push(f)
    children.set(parent, list)
  }
  for (const list of children.values()) list.sort(byName)
  return { byId, children }
}

export function childFolders(index: FolderIndex, parentId: string | null): Folder[] {
  return index.children.get(parentId) ?? []
}

/** Pfad von der obersten Ebene bis zum Ordner (ohne „Bibliothek“); leer für die oberste Ebene */
export function folderPath(index: FolderIndex, id: string | null): Folder[] {
  const path: Folder[] = []
  let current = id ? index.byId.get(id) : undefined
  while (current && path.length <= 50) {
    path.unshift(current)
    current = current.parentId ? index.byId.get(current.parentId) : undefined
  }
  return path
}

/** Ebene eines Ordners: oberste Ebene = 1 */
export function folderDepth(index: FolderIndex, id: string): number {
  return folderPath(index, id).length
}

/** Ordner und alle Unterordner (IDs) */
export function subtreeIds(index: FolderIndex, id: string): Set<string> {
  const ids = new Set<string>([id])
  const stack = [id]
  while (stack.length) {
    for (const child of childFolders(index, stack.pop()!)) {
      if (!ids.has(child.id)) {
        ids.add(child.id)
        stack.push(child.id)
      }
    }
  }
  return ids
}

/** Höhe eines Teilbaums: Ordner ohne Unterordner = 1 */
export function subtreeHeight(index: FolderIndex, id: string, guard = 0): number {
  if (guard > 50) return 1
  const kids = childFolders(index, id)
  return 1 + Math.max(0, ...kids.map((k) => subtreeHeight(index, k.id, guard + 1)))
}

export type MoveCheck = { ok: true } | { ok: false; reason: string }

/** Darf der Ordner `id` in `target` (null = oberste Ebene) verschoben werden? */
export function canMoveFolder(index: FolderIndex, id: string, target: string | null): MoveCheck {
  const folder = index.byId.get(id)
  if (!folder) return { ok: false, reason: 'Diesen Ordner gibt es nicht mehr.' }
  if (target === folder.parentId) return { ok: false, reason: 'Der Ordner liegt schon hier.' }
  if (target && subtreeIds(index, id).has(target)) {
    return { ok: false, reason: 'Ein Ordner kann nicht in sich selbst verschoben werden.' }
  }
  const depth = (target ? folderDepth(index, target) : 0) + subtreeHeight(index, id)
  if (depth > MAX_FOLDER_DEPTH) {
    return { ok: false, reason: `Ordner können höchstens ${MAX_FOLDER_DEPTH} Ebenen tief sein.` }
  }
  const clash = childFolders(index, target).some(
    (f) => f.id !== id && sameName(f.name, folder.name),
  )
  if (clash) return { ok: false, reason: `Dort gibt es schon einen Ordner „${folder.name}“.` }
  return { ok: true }
}

/** Darf in `parentId` ein neuer Ordner (bzw. einer mit diesem Namen) entstehen? */
export function checkFolderName(
  index: FolderIndex,
  parentId: string | null,
  name: string,
  ownId?: string,
): MoveCheck {
  const trimmed = name.trim()
  if (!trimmed) return { ok: false, reason: 'Bitte einen Namen eingeben.' }
  if (trimmed.length > MAX_FOLDER_NAME) {
    return { ok: false, reason: `Höchstens ${MAX_FOLDER_NAME} Zeichen.` }
  }
  if (childFolders(index, parentId).some((f) => f.id !== ownId && sameName(f.name, trimmed))) {
    return { ok: false, reason: `Hier gibt es schon einen Ordner „${trimmed}“.` }
  }
  return { ok: true }
}

/** Darf in `parentId` ein Unterordner angelegt werden (Tiefe)? */
export function canCreateIn(index: FolderIndex, parentId: string | null): boolean {
  return (parentId ? folderDepth(index, parentId) : 0) < MAX_FOLDER_DEPTH
}

function sameName(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}

/** Baum als flache Liste mit Ebene (für die Ordnerauswahl) */
export function flattenTree(index: FolderIndex): { folder: Folder; level: number }[] {
  const out: { folder: Folder; level: number }[] = []
  const walk = (parent: string | null, level: number) => {
    if (level > 50) return
    for (const f of childFolders(index, parent)) {
      out.push({ folder: f, level })
      walk(f.id, level + 1)
    }
  }
  walk(null, 1)
  return out
}

/** Anzahl der Quizze je Ordner – direkt darin und inklusive Unterordnern */
export function countQuizzes(
  index: FolderIndex,
  quizzes: readonly { folderId: string | null }[],
): Map<string, { direct: number; total: number }> {
  const direct = new Map<string, number>()
  for (const q of quizzes) {
    if (q.folderId) direct.set(q.folderId, (direct.get(q.folderId) ?? 0) + 1)
  }
  const result = new Map<string, { direct: number; total: number }>()
  for (const id of index.byId.keys()) {
    let total = 0
    for (const sub of subtreeIds(index, id)) total += direct.get(sub) ?? 0
    result.set(id, { direct: direct.get(id) ?? 0, total })
  }
  return result
}

/** Pfad als Text, z. B. „EF › Funktionen“ (leer = oberste Ebene) */
export function pathLabel(index: FolderIndex, id: string | null): string {
  return folderPath(index, id)
    .map((f) => f.name)
    .join(' › ')
}
