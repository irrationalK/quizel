import { describe, expect, it } from 'vitest'
import {
  canCreateIn,
  canMoveFolder,
  checkFolderName,
  countQuizzes,
  flattenTree,
  folderPath,
  indexFolders,
  pathLabel,
  subtreeHeight,
  type Folder,
} from './folders'

const folders: Folder[] = [
  { id: 'ef', parentId: null, name: 'EF' },
  { id: 'fn', parentId: 'ef', name: 'Funktionen' },
  { id: 'sy', parentId: 'fn', name: 'Symmetrie' },
  { id: 'q1', parentId: null, name: 'Q1' },
  { id: 'k7', parentId: null, name: 'Klasse 7' },
  { id: 'k10', parentId: null, name: 'Klasse 10' },
]
const index = indexFolders(folders)

describe('Ordner', () => {
  it('Pfad und Bezeichnung', () => {
    expect(folderPath(index, 'sy').map((f) => f.id)).toEqual(['ef', 'fn', 'sy'])
    expect(folderPath(index, null)).toEqual([])
    expect(pathLabel(index, 'sy')).toBe('EF › Funktionen › Symmetrie')
  })

  it('sortiert natürlich (Klasse 7 vor Klasse 10)', () => {
    expect(flattenTree(index).map((t) => `${t.level}:${t.folder.name}`)).toEqual([
      '1:EF',
      '2:Funktionen',
      '3:Symmetrie',
      '1:Klasse 7',
      '1:Klasse 10',
      '1:Q1',
    ])
  })

  it('Verschieben: nicht in sich selbst, nicht an denselben Ort', () => {
    expect(canMoveFolder(index, 'ef', 'sy').ok).toBe(false)
    expect(canMoveFolder(index, 'ef', 'ef').ok).toBe(false)
    expect(canMoveFolder(index, 'fn', 'ef').ok).toBe(false)
    expect(canMoveFolder(index, 'fn', null).ok).toBe(true)
    expect(canMoveFolder(index, 'q1', 'sy').ok).toBe(true)
  })

  it('Verschieben: höchstens 5 Ebenen', () => {
    const deep = indexFolders([
      ...folders,
      { id: 'l4', parentId: 'sy', name: 'Ebene 4' },
      { id: 'q1a', parentId: 'q1', name: 'Unter Q1' },
    ])
    expect(subtreeHeight(deep, 'q1')).toBe(2)
    expect(canMoveFolder(deep, 'q1', 'sy').ok).toBe(true) // 3 + 2
    expect(canMoveFolder(deep, 'q1', 'l4')).toEqual({
      ok: false,
      reason: 'Ordner können höchstens 5 Ebenen tief sein.',
    })
    expect(canCreateIn(deep, 'l4')).toBe(true)
    const deeper = indexFolders([
      ...folders,
      { id: 'l4', parentId: 'sy', name: 'x' },
      { id: 'l5', parentId: 'l4', name: 'y' },
    ])
    expect(canCreateIn(deeper, 'l5')).toBe(false)
  })

  it('Verschieben: kein gleichnamiger Ordner am Ziel', () => {
    const clash = indexFolders([...folders, { id: 'fn2', parentId: null, name: 'funktionen' }])
    expect(canMoveFolder(clash, 'fn', null).ok).toBe(false)
  })

  it('Namen prüfen', () => {
    expect(checkFolderName(index, null, '  ').ok).toBe(false)
    expect(checkFolderName(index, null, 'ef').ok).toBe(false)
    expect(checkFolderName(index, null, 'EF', 'ef').ok).toBe(true)
    expect(checkFolderName(index, 'ef', 'EF').ok).toBe(true)
    expect(checkFolderName(index, null, 'x'.repeat(81)).ok).toBe(false)
  })

  it('zählt Quizze direkt und mit Unterordnern', () => {
    const counts = countQuizzes(index, [
      { folderId: 'ef' },
      { folderId: 'sy' },
      { folderId: 'sy' },
      { folderId: null },
    ])
    expect(counts.get('ef')).toEqual({ direct: 1, total: 3 })
    expect(counts.get('sy')).toEqual({ direct: 2, total: 2 })
    expect(counts.get('q1')).toEqual({ direct: 0, total: 0 })
  })

  it('Ordner mit unbekanntem Elternordner landen oben', () => {
    const orphan = indexFolders([{ id: 'x', parentId: 'weg', name: 'X' }])
    expect(flattenTree(orphan).map((t) => t.level)).toEqual([1])
  })
})
