/** Bildadresse: App-Dateien liegen unter `public/` und werden relativ zur Basis-URL geladen. */
export function imageUrl(src: string): string {
  if (/^https:\/\//.test(src)) return src
  return `${import.meta.env.BASE_URL}${src.replace(/^\/+/, '')}`
}
