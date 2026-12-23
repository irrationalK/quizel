const DAY = 86_400_000

/** Kalendertage von `now` bis `iso` in Ortszeit (heute = 0, vergangen = negativ) */
export function daysUntil(iso: string, now: Date): number {
  const d = new Date(iso)
  const day = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())
  return Math.round((day(d) - day(now)) / DAY)
}

/** „noch 3 Tage“, „noch 1 Tag“, „heute“ */
export function timeLeft(iso: string, now: Date): string {
  const n = daysUntil(iso, now)
  return n <= 0 ? 'heute' : n === 1 ? 'noch 1 Tag' : `noch ${n} Tage`
}

/** „wird in 3 Tagen gelöscht“, „wird heute gelöscht“ */
export function deletionNote(iso: string, now: Date): string {
  const n = daysUntil(iso, now)
  return n <= 0
    ? 'wird heute gelöscht'
    : n === 1
      ? 'wird morgen gelöscht'
      : `wird in ${n} Tagen gelöscht`
}
