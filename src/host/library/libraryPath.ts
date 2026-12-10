/** Adresse der Bibliothek mit geöffnetem Ordner (null = oberste Ebene) */
export function libraryPath(folderId: string | null | undefined): string {
  return folderId ? `/host?ordner=${encodeURIComponent(folderId)}` : '/host'
}

/** Name des Such-Parameters für den geöffneten Ordner */
export const FOLDER_PARAM = 'ordner'
