const due = new Intl.DateTimeFormat('de-DE', {
  weekday: 'short',
  day: 'numeric',
  month: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** z. B. „Do., 14.1., 08:00“ */
export const formatDue = (iso: string) => due.format(new Date(iso))

export const percent = (score: number) => `${Math.round(score * 100)} %`
